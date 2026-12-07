import { beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, ingest, makeCompany, userClient, type Db } from "./helpers";

/** «Campaña» de cada lead: cálculo automático, cambios de la agencia y permisos. */
let companyA: string, companyB: string;
let agency: { id: string; db: Db }, ownerA: { id: string; db: Db };

beforeAll(async () => {
  [companyA, companyB] = await Promise.all([makeCompany("Campañas A"), makeCompany("Campañas B")]);
  [agency, ownerA] = await Promise.all([userClient("agencia-campanas"), userClient("titular-campanas")]);
  await admin.from("agency_members").insert({ user_id: agency.id });
  await addMember(companyA, ownerA.id);
});

describe("cálculo automático", () => {
  it("usa la campaña de Meta; si no hay, el formulario; si no, «Sin campaña» (null)", async () => {
    const meta = await ingest(companyA, { campaign_name: "  Baños otoño ", form_name: "Form baños" });
    const form = await ingest(companyA, { form_name: "Form cocinas" });
    const none = await ingest(companyA, { source: "manual", provider: null, external_id: null });
    const { data } = await admin.from("leads").select("id, campaign").in("id", [meta.lead_id, form.lead_id, none.lead_id]);
    const by = Object.fromEntries((data ?? []).map((l) => [l.id, l.campaign]));
    expect(by[meta.lead_id]).toBe("Baños otoño");
    expect(by[form.lead_id]).toBe("Form cocinas");
    expect(by[none.lead_id]).toBeNull();
  });
});

describe("cambio manual por la agencia", () => {
  it("la agencia la cambia, queda auditada y vacío vuelve a la automática", async () => {
    const { lead_id } = await ingest(companyA, { form_name: "Form ventanas" });
    const r = await agency.db.rpc("lead_set_campaign", { p_lead_id: lead_id, p_campaign: "Campaña 1" });
    expect(r.error).toBeNull();
    expect(r.data).toBe("Campaña 1");
    let { data } = await admin.from("leads").select("campaign, campaign_manual").eq("id", lead_id).single();
    expect(data).toEqual({ campaign: "Campaña 1", campaign_manual: true });
    const { data: audit } = await admin.from("audit_log").select("action, after").eq("entity_id", lead_id).eq("action", "lead.campaign");
    expect(audit?.[0]?.after).toEqual({ campaign: "Campaña 1" });

    const back = await agency.db.rpc("lead_set_campaign", { p_lead_id: lead_id, p_campaign: "" });
    expect(back.data).toBe("Form ventanas");
    ({ data } = await admin.from("leads").select("campaign, campaign_manual").eq("id", lead_id).single());
    expect(data).toEqual({ campaign: "Form ventanas", campaign_manual: false });
  });

  it("un reformista no puede cambiar la campaña", async () => {
    const { lead_id } = await ingest(companyA);
    const r = await ownerA.db.rpc("lead_set_campaign", { p_lead_id: lead_id, p_campaign: "Otra" });
    expect(r.error?.message).toMatch(/agencia/);
  });

  it("nombre demasiado largo → error claro", async () => {
    const { lead_id } = await ingest(companyA);
    const r = await agency.db.rpc("lead_set_campaign", { p_lead_id: lead_id, p_campaign: "x".repeat(121) });
    expect(r.error?.message).toMatch(/120/);
  });
});

describe("resumen por campaña", () => {
  it("la agencia ve todas las empresas; el reformista solo la suya", async () => {
    await ingest(companyB, { campaign_name: "Solo de B" });
    const all = await agency.db.rpc("campaign_summary", {});
    expect(all.error).toBeNull();
    expect(all.data?.some((r) => r.company_id === companyB && r.campaign === "Solo de B")).toBe(true);

    const mine = await ownerA.db.rpc("campaign_summary", {});
    expect(mine.error).toBeNull();
    expect(mine.data?.length).toBeGreaterThan(0);
    expect(mine.data?.every((r) => r.company_id === companyA)).toBe(true);
  });

  it("los duplicados no cuentan", async () => {
    const phone = `+3469${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    await ingest(companyB, { campaign_name: "Dup test", phone_e164: phone });
    await ingest(companyB, { campaign_name: "Dup test", phone_e164: phone });
    const { data } = await agency.db.rpc("campaign_summary", { p_company_id: companyB });
    expect(data?.find((r) => r.campaign === "Dup test")?.total).toBe(1);
  });
});
