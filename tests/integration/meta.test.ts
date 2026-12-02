import { beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { admin, makeCompany, run } from "./helpers";
import { fakeGraph } from "./fake-graph";
import { createGraphClient } from "@/lib/meta/graph";
import { encryptToken } from "@/lib/crypto/token-cipher";
import { processLeadgen, subscribePage, syncConnection, testConnection, type MetaDeps } from "@/lib/meta/service";
import { receiveMetaWebhook } from "@/lib/meta/webhook-handler";
import { runJobs } from "@/lib/jobs/runner";

const SECRET = "secreto-app-tests";
const key = process.env.TOKEN_ENCRYPTION_KEY!;
const unique = String(Date.now()).slice(-9);
const pageId = `91${unique}`;
const formId = `92${unique}`;
const fake = fakeGraph(pageId, formId);
const deps: MetaDeps = { admin, graph: createGraphClient({ version: "v26.0", appSecret: SECRET, fetchImpl: fake.fetchImpl }), encryptionKey: key };

let companyId: string;
let connectionId: string;

const signedBody = (leadgenId: string) => {
  const body = JSON.stringify({
    object: "page",
    entry: [{ id: pageId, time: 1764600000, changes: [{ field: "leadgen", value: { leadgen_id: leadgenId, page_id: pageId, form_id: formId, created_time: 1764600000 } }] }],
  });
  return { raw: new TextEncoder().encode(body), sig: `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}` };
};

beforeAll(async () => {
  companyId = await makeCompany(`Meta ${run}`);
  const { data, error } = await admin.from("lead_connections").insert({
    company_id: companyId, provider: "meta", external_account_id: pageId,
    credentials_ciphertext: await encryptToken("SYSTEM_USER_TOKEN", key), credentials_hint: "…KEN",
  }).select("id").single();
  if (error) throw error;
  connectionId = data.id;
});

describe("webhook de Meta", () => {
  it("firma no válida → 401 y no se guarda nada", async () => {
    const { raw } = signedBody(`93${unique}0`);
    const before = await admin.from("inbound_webhook_events").select("*", { count: "exact", head: true });
    const r = await receiveMetaWebhook(admin, raw, "sha256=" + "0".repeat(64), SECRET);
    const after = await admin.from("inbound_webhook_events").select("*", { count: "exact", head: true });
    expect(r.status).toBe(401);
    expect(after.count).toBe(before.count);
  });

  it("firma válida → guarda el evento en bruto y encola un trabajo; un reenvío no duplica", async () => {
    const leadgenId = `93${unique}1`;
    fake.addLead(leadgenId, "+34622000001");
    const { raw, sig } = signedBody(leadgenId);
    expect((await receiveMetaWebhook(admin, raw, sig, SECRET)).status).toBe(200);
    expect((await receiveMetaWebhook(admin, raw, sig, SECRET)).status).toBe(200); // Meta reenvía
    const { count } = await admin.from("jobs").select("*", { count: "exact", head: true }).eq("dedupe_key", `meta_fetch_lead:${leadgenId}`);
    expect(count).toBe(1);

    // La cola lee el lead en la Graph API y lo guarda con todos sus datos
    await runJobs(admin, { meta_fetch_lead: (p) => processLeadgen(deps, p as never) }, 50);
    const { data: lead } = await admin.from("leads").select("*").eq("external_id", leadgenId).single();
    expect(lead).toMatchObject({
      company_id: companyId, source: "meta_webhook", provider: "meta", phone_e164: "+34622000001",
      campaign_name: "Baños diciembre", ad_name: "Vídeo baño", external_form_id: formId, connection_id: connectionId,
    });
    expect(lead?.raw_payload).toMatchObject({ id: leadgenId });
    const { data: conn } = await admin.from("lead_connections").select("status, last_lead_at").eq("id", connectionId).single();
    expect(conn?.status).toBe("activa");
    expect(conn?.last_lead_at).not.toBeNull();
    // El formulario desconocido se registra solo
    const { data: form } = await admin.from("lead_connection_forms").select("auto_detected").eq("external_form_id", formId).single();
    expect(form?.auto_detected).toBe(true);
  });

  it("procesar dos veces el mismo lead (webhook + reintento) no lo duplica", async () => {
    const leadgenId = `93${unique}2`;
    fake.addLead(leadgenId, "+34622000002");
    const a = await processLeadgen(deps, { leadgenId, pageId });
    const b = await processLeadgen(deps, { leadgenId, pageId });
    expect(a.was_created).toBe(true);
    expect(b).toMatchObject({ was_created: false, lead_id: a.lead_id });
  });
});

describe("sincronización de respaldo", () => {
  it("recupera los leads cuyo webhook se perdió, sin duplicar los ya recibidos", async () => {
    const lost = `93${unique}3`;
    fake.addLead(lost, "+34622000003");
    const r = await syncConnection(deps, connectionId);
    expect(r.created).toBe(1); // solo el perdido: los anteriores ya estaban
    const { data } = await admin.from("leads").select("source").eq("external_id", lost).single();
    expect(data?.source).toBe("meta_sync");
    const again = await syncConnection(deps, connectionId);
    expect(again.created).toBe(0);
  });
});

describe("pantalla de conexión", () => {
  it("«Probar conexión» comprueba token, suscripción, formularios y último lead", async () => {
    let checks = await testConnection(deps, connectionId);
    expect(checks.find((c) => c.label === "Webhook (leadgen)")?.ok).toBe(false);
    await subscribePage(deps, connectionId);
    checks = await testConnection(deps, connectionId);
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(checks.find((c) => c.label === "Lectura de leads")?.detail).toMatch(/Último lead en Meta/);
    const { data: form } = await admin.from("lead_connection_forms").select("name").eq("external_form_id", formId).single();
    expect(form?.name).toBe("Presupuesto baño");
  });

  it("token caducado → la conexión queda marcada y el trabajo se reintenta", async () => {
    fake.state.tokenExpired = true;
    await expect(processLeadgen(deps, { leadgenId: `93${unique}9`, pageId })).rejects.toThrow(/expired/);
    const { data } = await admin.from("lead_connections").select("status, last_error").eq("id", connectionId).single();
    expect(data?.status).toBe("token_caducado");
    fake.state.tokenExpired = false;
  });

  it("el token nunca se guarda en claro", async () => {
    const { data } = await admin.from("lead_connections").select("credentials_ciphertext").eq("id", connectionId).single();
    expect(data?.credentials_ciphertext).toMatch(/^v1:/);
    expect(data?.credentials_ciphertext).not.toContain("SYSTEM_USER_TOKEN");
  });
});
