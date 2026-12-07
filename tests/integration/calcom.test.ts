import { beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { admin, makeCompany, run } from "./helpers";
import { receiveCalWebhook } from "@/lib/calcom/webhook-handler";

/** Reservas de Cal.com → leads con su campaña. */
const SECRET = "secreto-cal-tests";
const slug = `presupuestos-${run}`;
let companyId: string;

const send = (body: unknown, secret = SECRET) => {
  const raw = JSON.stringify(body);
  const sig = createHmac("sha256", secret).update(raw).digest("hex");
  return receiveCalWebhook(admin, new TextEncoder().encode(raw), sig, SECRET);
};

const booking = (uid: string, extra: Record<string, unknown> = {}) => ({
  triggerEvent: "BOOKING_CREATED",
  createdAt: new Date().toISOString(),
  payload: {
    uid, type: slug, startTime: "2026-12-09T09:30:00.000Z", createdAt: new Date().toISOString(),
    responses: {
      name: { label: "Tu nombre", value: "Marta Reformas" },
      email: { label: "Email", value: `Marta.${uid}@Ejemplo.test` },
      attendeePhoneNumber: { label: "Teléfono", value: `+34 6${String(Date.now()).slice(-8)}` },
      notes: { label: "¿Qué obra quieres hacer?", value: "Cocina completa" },
    },
    attendees: [{ name: "Marta Reformas", email: `marta.${uid}@ejemplo.test` }],
    tracking: { utm_source: "meta", utm_medium: "paid", utm_campaign: "presupuestos", utm_content: "video2" },
    ...extra,
  },
});

beforeAll(async () => {
  companyId = await makeCompany(`Cal ${run}`);
  const { data: conn, error } = await admin.from("lead_connections").insert({
    company_id: companyId, provider: "calcom", external_account_id: `click-market-${run}`, status: "activa",
  }).select("id").single();
  if (error) throw error;
  const f = await admin.from("lead_connection_forms").insert({
    connection_id: conn.id, company_id: companyId, external_form_id: slug,
    name: "Llamada presupuestos (Cal.com)", campaign_label: "CD | LEADS | PRESUPUESTOS | CALENDARIO",
  });
  if (f.error) throw f.error;
});

describe("webhook de Cal.com", () => {
  it("firma falsa → 401 y no se guarda nada", async () => {
    const r = await send(booking(`f${run}`), "otra-clave");
    expect(r.status).toBe(401);
    const { count } = await admin.from("leads").select("*", { count: "exact", head: true }).eq("external_id", `f${run}`);
    expect(count).toBe(0);
  });

  it("PING de Cal.com al guardar el webhook → 200", async () => {
    expect((await send({ triggerEvent: "PING", payload: {} })).body).toMatchObject({ ping: true });
  });

  it("reserva creada → lead con su campaña, anuncio, hora de la llamada y aviso al reformista", async () => {
    const uid = `a${run}`;
    const r = await send(booking(uid));
    expect(r.status).toBe(200);
    expect(r.createdLeadId).toBeTruthy();
    const { data: lead } = await admin.from("leads").select("*").eq("provider", "calcom").eq("external_id", uid).single();
    expect(lead).toMatchObject({
      company_id: companyId, source: "calendario", full_name: "Marta Reformas", email: `marta.${uid}@ejemplo.test`,
      campaign: "CD | LEADS | PRESUPUESTOS | CALENDARIO", ad_name: "video2", is_organic: false, status: "nuevo",
    });
    expect(lead?.phone_e164).toMatch(/^\+346\d{8}$/);
    expect(lead?.form_answers).toEqual(expect.arrayContaining([
      { pregunta: "Llamada reservada", respuesta: expect.stringMatching(/9 de diciembre de 2026.*10:30/) },
      { pregunta: "¿Qué obra quieres hacer?", respuesta: "Cocina completa" },
    ]));
    const { count } = await admin.from("jobs").select("*", { count: "exact", head: true }).eq("dedupe_key", `notify_new_lead:${lead!.id}`);
    expect(count).toBe(1);

    // Cal.com reintenta: no se duplica
    const again = await send(booking(uid));
    expect(again.createdLeadId).toBeUndefined();
    const { count: n } = await admin.from("leads").select("*", { count: "exact", head: true }).eq("external_id", uid);
    expect(n).toBe(1);
  });

  it("reprogramada → nota en el historial, sin lead nuevo; cancelada → nota", async () => {
    const uid = `b${run}`;
    await send(booking(uid));
    const { data: lead } = await admin.from("leads").select("id").eq("external_id", uid).single();

    const re = await send({ triggerEvent: "BOOKING_RESCHEDULED", payload: { ...booking(`b2${run}`).payload, rescheduleUid: uid, startTime: "2026-12-10T16:00:00.000Z" } });
    expect(re.body).toMatchObject({ reprogramada: true, lead_id: lead!.id });
    const { count } = await admin.from("leads").select("*", { count: "exact", head: true }).eq("external_id", `b2${run}`);
    expect(count).toBe(0);

    await send({ triggerEvent: "BOOKING_CANCELLED", payload: { uid, type: slug } });
    const { data: notes } = await admin.from("lead_events").select("note").eq("lead_id", lead!.id).eq("event_type", "nota").order("created_at");
    expect(notes?.map((n) => n.note)).toEqual([
      expect.stringMatching(/Ha cambiado la llamada al .*10 de diciembre de 2026.*17:00/),
      "Ha cancelado la llamada reservada (Cal.com).",
    ]);
  });

  it("un evento de Cal.com sin configurar no crea leads y queda anotado", async () => {
    const r = await send({ ...booking(`c${run}`), payload: { ...booking(`c${run}`).payload, type: "otro-evento" } });
    expect(r.status).toBe(200);
    expect(String(r.body.ignorado)).toMatch(/sin configurar/);
    const { count } = await admin.from("leads").select("*", { count: "exact", head: true }).eq("external_id", `c${run}`);
    expect(count).toBe(0);
  });
});
