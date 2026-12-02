import { beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, ingest, makeCompany, quotePath, today, userClient, type Db } from "./helpers";

let company: string;
let owner: { id: string; db: Db };
let agency: { id: string; db: Db };

beforeAll(async () => {
  company = await makeCompany("Reglas");
  owner = await userClient("reglas");
  agency = await userClient("agencia");
  await addMember(company, owner.id);
  await admin.from("agency_members").insert({ user_id: agency.id });
});

const idSuffix = String(Date.now()).slice(-10);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const monthsAgo = (m: number) => { const d = new Date(); d.setMonth(d.getMonth() - m); return d.toISOString(); };

async function acceptNew(leadId: string, amount: number, db: Db = owner.db) {
  const { data: q, error } = await db.rpc("quote_create", { p_lead_id: leadId, p_amount_net: amount, p_sent_on: today() });
  if (error) throw error;
  const r = await db.rpc("quote_accept", { p_quote_id: q.id, p_accepted_on: today(), p_file_path: quotePath(company, leadId, q.id) });
  if (r.error) throw r.error;
  return q.id;
}

describe("regla de las 48 h: «Ya era cliente»", () => {
  it("el reformista puede marcarlo dentro del plazo", async () => {
    const { lead_id } = await ingest(company);
    await admin.from("leads").update({ received_at: hoursAgo(47) }).eq("id", lead_id);
    const { error } = await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado", p_discard_reason: "ya_era_cliente" });
    expect(error).toBeNull();
  });

  it("pasado el plazo, el reformista recibe un error y la agencia sí puede", async () => {
    const { lead_id } = await ingest(company);
    await admin.from("leads").update({ received_at: hoursAgo(49) }).eq("id", lead_id);
    const r1 = await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado", p_discard_reason: "ya_era_cliente" });
    expect(r1.error?.code).toBe("P0001");
    expect(r1.error?.message).toMatch(/48 h/);
    // otros motivos de descarte sí se permiten
    const r2 = await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado", p_discard_reason: "fuera_de_zona" });
    expect(r2.error).toBeNull();
    const r3 = await agency.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado", p_discard_reason: "ya_era_cliente" });
    expect(r3.error).toBeNull();
    const { data: ev } = await admin.from("lead_events").select("event_type, actor_kind").eq("lead_id", lead_id).order("id", { ascending: false }).limit(1);
    expect(ev?.[0]).toEqual({ event_type: "correccion_admin", actor_kind: "agencia" });
    const { count } = await admin.from("audit_log").select("*", { count: "exact", head: true }).eq("entity_id", lead_id).eq("action", "lead.status_change");
    expect(count).toBe(1);
  });

  it("el plazo es configurable por empresa", async () => {
    await admin.from("company_settings").update({ known_contact_window_hours: 72 }).eq("company_id", company);
    const { lead_id } = await ingest(company);
    await admin.from("leads").update({ received_at: hoursAgo(60) }).eq("id", lead_id);
    const { error } = await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado", p_discard_reason: "ya_era_cliente" });
    expect(error).toBeNull();
    await admin.from("company_settings").update({ known_contact_window_hours: 48 }).eq("company_id", company);
  });
});

describe("estados", () => {
  it("rechazado y descartado exigen motivo; «otro» exige nota", async () => {
    const { lead_id } = await ingest(company);
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "rechazado" })).error?.message).toMatch(/motivo/);
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "descartado" })).error?.message).toMatch(/motivo/);
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "rechazado", p_rejection_reason: "otro" })).error?.message).toMatch(/nota/);
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "rechazado", p_rejection_reason: "precio" })).error).toBeNull();
  });

  it("«aceptado» no se elige a mano y «presupuesto enviado» exige presupuesto", async () => {
    const { lead_id } = await ingest(company);
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "aceptado" })).error?.code).toBe("P0001");
    expect((await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "presupuesto_enviado" })).error?.message).toMatch(/importe/);
  });

  it("crear un presupuesto pasa el lead a «presupuesto enviado»; aceptarlo, a «aceptado»", async () => {
    const { lead_id } = await ingest(company);
    const { data: q } = await owner.db.rpc("quote_create", { p_lead_id: lead_id, p_amount_net: 5000, p_sent_on: today() });
    expect((await admin.from("leads").select("status").eq("id", lead_id).single()).data?.status).toBe("presupuesto_enviado");
    await owner.db.rpc("quote_accept", { p_quote_id: q!.id, p_accepted_on: today(), p_file_path: quotePath(company, lead_id, q!.id) });
    expect((await admin.from("leads").select("status").eq("id", lead_id).single()).data?.status).toBe("aceptado");
    // y ya no lo puede cambiar el reformista
    const r = await owner.db.rpc("lead_change_status", { p_lead_id: lead_id, p_to: "rechazado", p_rejection_reason: "precio" });
    expect(r.error?.message).toMatch(/agencia/);
  });

  it("aceptar exige archivo, fecha válida y ruta de la propia empresa", async () => {
    const { lead_id } = await ingest(company);
    const { data: q } = await owner.db.rpc("quote_create", { p_lead_id: lead_id, p_amount_net: 100, p_sent_on: today() });
    const noFile = await owner.db.rpc("quote_accept", { p_quote_id: q!.id, p_accepted_on: today() });
    expect(noFile.error?.message).toMatch(/PDF o foto/);
    const otherPath = await owner.db.rpc("quote_accept", { p_quote_id: q!.id, p_accepted_on: today(), p_file_path: `otra-empresa/${lead_id}/${q!.id}/x.pdf` });
    expect(otherPath.error?.code).toBe("22023");
    const future = await owner.db.rpc("quote_accept", { p_quote_id: q!.id, p_accepted_on: "2999-01-01", p_file_path: quotePath(company, lead_id, q!.id) });
    expect(future.error?.message).toMatch(/fecha/);
  });
});

describe("comisiones y ventana de atribución", () => {
  it("5 % del importe sin IVA, redondeado como en contabilidad", async () => {
    const { lead_id } = await ingest(company);
    const quoteId = await acceptNew(lead_id, 12000.5);
    const { data } = await admin.from("commissions").select("base_amount, rate, commission_amount").eq("quote_id", quoteId).single();
    expect(data).toEqual({ base_amount: 12000.5, rate: 0.05, commission_amount: 600.03 });
  });

  it("varios presupuestos aceptados (ampliación) generan varias comisiones", async () => {
    const { lead_id } = await ingest(company);
    await acceptNew(lead_id, 10000);
    await acceptNew(lead_id, 2000);
    const { data } = await admin.from("commissions").select("commission_amount").eq("lead_id", lead_id);
    expect(data?.map((c) => c.commission_amount).sort()).toEqual([100, 500]);
  });

  it("cambiar el % no altera las comisiones ya generadas", async () => {
    const { lead_id } = await ingest(company);
    const first = await acceptNew(lead_id, 1000);
    await admin.from("company_settings").update({ commission_rate: 0.07 }).eq("company_id", company);
    const second = await acceptNew(lead_id, 1000);
    await admin.from("company_settings").update({ commission_rate: 0.05 }).eq("company_id", company);
    const { data } = await admin.from("commissions").select("quote_id, rate, commission_amount").in("quote_id", [first, second]);
    expect(data?.find((c) => c.quote_id === first)).toMatchObject({ rate: 0.05, commission_amount: 50 });
    expect(data?.find((c) => c.quote_id === second)).toMatchObject({ rate: 0.07, commission_amount: 70 });
  });

  it("dentro de los 12 meses cuenta; fuera, no genera comisión", async () => {
    const inside = await ingest(company, { external_created_at: monthsAgo(11) });
    const outside = await ingest(company, { external_created_at: monthsAgo(13) });
    await acceptNew(inside.lead_id, 1000);
    await acceptNew(outside.lead_id, 1000);
    const { data } = await admin.from("commissions").select("lead_id").in("lead_id", [inside.lead_id, outside.lead_id]);
    expect(data?.map((c) => c.lead_id)).toEqual([inside.lead_id]);
    const { data: ev } = await admin.from("lead_events").select("metadata").eq("lead_id", outside.lead_id).eq("event_type", "presupuesto_aceptado").single();
    expect((ev?.metadata as Record<string, unknown>).in_attribution_window).toBe(false);
  });

  it("la ventana es la del momento de llegada del lead", async () => {
    const lead = await ingest(company, { external_created_at: monthsAgo(8) });
    await admin.from("company_settings").update({ attribution_window_months: 6 }).eq("company_id", company);
    await acceptNew(lead.lead_id, 1000); // el lead se creó con ventana de 12 meses
    await admin.from("company_settings").update({ attribution_window_months: 12 }).eq("company_id", company);
    const { count } = await admin.from("commissions").select("*", { count: "exact", head: true }).eq("lead_id", lead.lead_id);
    expect(count).toBe(1);
  });

  it("la empresa no corrige importes aceptados; la agencia sí, con motivo y auditoría", async () => {
    const { lead_id } = await ingest(company);
    const quoteId = await acceptNew(lead_id, 1000);
    const byOwner = await owner.db.rpc("quote_update_amount", { p_quote_id: quoteId, p_amount_net: 1, p_reason: "rebaja" });
    expect(byOwner.error?.message).toMatch(/agencia/);
    const byAgency = await agency.db.rpc("quote_update_amount", { p_quote_id: quoteId, p_amount_net: 800, p_reason: "Error al teclear" });
    expect(byAgency.error).toBeNull();
    const { data } = await admin.from("commissions").select("base_amount, commission_amount").eq("quote_id", quoteId).single();
    expect(data).toEqual({ base_amount: 800, commission_amount: 40 });
    const { count } = await admin.from("audit_log").select("*", { count: "exact", head: true }).eq("entity_id", quoteId);
    expect(count).toBe(1);
  });
});

describe("entrada de leads: idempotencia y duplicados", () => {
  it("el mismo ID de Meta no crea dos leads", async () => {
    const first = await ingest(company, { external_id: `88${idSuffix}1` });
    const again = await ingest(company, { external_id: `88${idSuffix}1`, full_name: "Reenvío" });
    expect(again).toMatchObject({ lead_id: first.lead_id, was_created: false });
    const { count } = await admin.from("leads").select("*", { count: "exact", head: true }).eq("external_id", `88${idSuffix}1`);
    expect(count).toBe(1);
  });

  it("mismo teléfono en la misma empresa → duplicado enlazado al original", async () => {
    const a = await ingest(company, { phone_e164: "+34655000111" });
    const b = await ingest(company, { phone_e164: "+34655000111" });
    expect(b).toMatchObject({ was_created: true, is_duplicate: true, duplicate_of: a.lead_id });
    const dup = await owner.db.rpc("lead_change_status", { p_lead_id: b.lead_id, p_to: "contactado" });
    expect(dup.error?.message).toMatch(/duplicado/);
  });

  it("mismo email (sin distinguir mayúsculas) → duplicado", async () => {
    const a = await ingest(company, { email: "rosa@ejemplo.test" });
    const b = await ingest(company, { email: "ROSA@Ejemplo.test" });
    expect(b.duplicate_of).toBe(a.lead_id);
  });

  it("el mismo particular en otra empresa NO es duplicado", async () => {
    const other = await makeCompany("Otra");
    await ingest(company, { phone_e164: "+34655000222" });
    const b = await ingest(other, { phone_e164: "+34655000222" });
    expect(b.is_duplicate).toBe(false);
  });

  it("fuera de la ventana de atribución ya no es duplicado", async () => {
    await ingest(company, { phone_e164: "+34655000333", external_created_at: monthsAgo(14) });
    const b = await ingest(company, { phone_e164: "+34655000333" });
    expect(b.is_duplicate).toBe(false);
  });

  it("webhooks simultáneos del mismo lead: uno solo", async () => {
    const results = await Promise.all([1, 2, 3, 4].map(() => ingest(company, { external_id: `88${idSuffix}9` })));
    expect(results.filter((r) => r.was_created)).toHaveLength(1);
  });
});

describe("historial inmutable", () => {
  it("ni siquiera el servidor puede editar o borrar eventos", async () => {
    const { lead_id } = await ingest(company);
    const upd = await admin.from("lead_events").update({ note: "manipulado" }).eq("lead_id", lead_id);
    const del = await admin.from("lead_events").delete().eq("lead_id", lead_id);
    expect(upd.error?.message).toMatch(/no se puede modificar/);
    expect(del.error?.message).toMatch(/no se puede modificar/);
  });
});

describe("liquidación mensual", () => {
  it("incluye comisiones pendientes (también atrasadas) y excluye anuladas", async () => {
    const c = await makeCompany("Liquidación");
    await addMember(c, owner.id);
    const l1 = await ingest(c, { external_created_at: "2026-01-05T10:00:00Z" });
    const l2 = await ingest(c, { external_created_at: "2026-01-05T10:00:00Z" });
    const mk = async (leadId: string, date: string, amount: number) => {
      const { data: q } = await owner.db.rpc("quote_create", { p_lead_id: leadId, p_amount_net: amount, p_sent_on: date });
      await owner.db.rpc("quote_accept", { p_quote_id: q!.id, p_accepted_on: date, p_file_path: `${c}/${leadId}/${q!.id}/x.pdf` });
      return q!.id;
    };
    await mk(l1.lead_id, "2026-02-10", 1000);   // mes anterior, registrada tarde
    await mk(l1.lead_id, "2026-03-15", 2000);
    const voided = await mk(l2.lead_id, "2026-03-20", 3000);
    await mk(l2.lead_id, "2026-04-02", 4000);   // mes siguiente: no entra
    const { data: comm } = await admin.from("commissions").select("id").eq("quote_id", voided).single();
    expect((await agency.db.rpc("commission_void", { p_commission_id: comm!.id, p_reason: "Obra cancelada" })).error).toBeNull();

    const { data: s, error } = await agency.db.rpc("settlement_generate", { p_company_id: c, p_period: "2026-03-01" });
    expect(error).toBeNull();
    expect(s).toMatchObject({ period_start: "2026-03-01", period_end: "2026-03-31", line_count: 2, total_base: 3000, total_commission: 150 });
    // la empresa no lo ve en borrador
    const { data: visible } = await owner.db.from("settlements").select("id").eq("company_id", c);
    expect(visible).toEqual([]);
    // no se puede liquidar el mes en curso
    const current = await agency.db.rpc("settlement_generate", { p_company_id: c, p_period: today() });
    expect(current.error?.message).toMatch(/meses cerrados/);
  });
});
