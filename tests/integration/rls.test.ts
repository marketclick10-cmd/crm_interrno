import { beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, anon, ingest, makeCompany, quotePath, today, userClient, type Db } from "./helpers";

/**
 * Aislamiento entre empresas garantizado por RLS en Postgres:
 * un usuario de la empresa A no puede leer ni modificar nada de la empresa B.
 */
let companyA: string, companyB: string;
let userA: { id: string; db: Db }, userB: { id: string; db: Db }, memberA: { id: string; db: Db };
let leadA: string, leadB: string, quoteB: string;

beforeAll(async () => {
  [companyA, companyB] = await Promise.all([makeCompany("Empresa A"), makeCompany("Empresa B")]);
  [userA, userB, memberA] = await Promise.all([userClient("titular-a"), userClient("titular-b"), userClient("empleado-a")]);
  await addMember(companyA, userA.id);
  await addMember(companyA, memberA.id, "company_member");
  await addMember(companyB, userB.id);
  leadA = (await ingest(companyA)).lead_id;
  leadB = (await ingest(companyB)).lead_id;

  // Datos de dinero de B: presupuesto aceptado → comisión → liquidación en borrador
  const { data: q, error } = await userB.db.rpc("quote_create", { p_lead_id: leadB, p_amount_net: 1000, p_sent_on: today() });
  if (error) throw error;
  quoteB = q.id;
  const acc = await userB.db.rpc("quote_accept", {
    p_quote_id: quoteB, p_accepted_on: today(), p_file_path: quotePath(companyB, leadB, quoteB),
  });
  if (acc.error) throw acc.error;
});

describe("lectura: A no ve nada de B", () => {
  it.each(["leads", "lead_events", "quotes", "commissions", "company_settings", "company_members"] as const)(
    "tabla %s",
    async (table) => {
      const { data, error } = await userA.db.from(table).select("company_id").eq("company_id", companyB);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    },
  );

  it("companies", async () => {
    const { data } = await userA.db.from("companies").select("id");
    expect(data?.map((c) => c.id)).toEqual([companyA]);
  });

  it("A sí ve lo suyo", async () => {
    const { data } = await userA.db.from("leads").select("id");
    expect(data?.map((l) => l.id)).toEqual([leadA]);
  });

  it("el empleado de A ve los leads de A pero no los de B", async () => {
    const { data } = await memberA.db.from("leads").select("id, company_id");
    expect(data?.every((l) => l.company_id === companyA)).toBe(true);
    expect(data?.length).toBe(1);
  });

  it("tablas internas de la agencia: vacías para una empresa", async () => {
    for (const table of ["audit_log", "notifications", "verification_checks", "verification_samples", "agency_settings"] as const) {
      const { data } = await userA.db.from(table).select("*");
      expect(data, table).toEqual([]);
    }
  });

  it("sin acceso a la cola de trabajos ni a los webhooks en bruto", async () => {
    const jobs = await userA.db.from("jobs").select("*");
    const hooks = await userA.db.from("inbound_webhook_events").select("*");
    expect(jobs.error?.code).toBe("42501");
    expect(hooks.error?.code).toBe("42501");
  });

  it("nadie lee el token cifrado de Meta desde la API (ni la propia empresa)", async () => {
    const { error } = await userA.db.from("lead_connections").select("credentials_ciphertext");
    expect(error?.code).toBe("42501");
  });

  it("anónimo no ve nada", async () => {
    for (const table of ["leads", "companies", "quotes", "commissions", "settlements"] as const) {
      const { data, error } = await anon.from(table).select("*").limit(1);
      expect(data ?? [], table).toEqual([]);
      if (error) expect(error.code).toBe("42501");
    }
  });
});

describe("escritura: A no modifica nada de B", () => {
  it("no cambia el estado de un lead de B", async () => {
    const { error } = await userA.db.rpc("lead_change_status", { p_lead_id: leadB, p_to: "contactado" });
    expect(error?.code).toBe("P0002");
  });
  it("no añade notas ni presupuestos a un lead de B", async () => {
    const note = await userA.db.rpc("lead_add_note", { p_lead_id: leadB, p_note: "intrusión" });
    const quote = await userA.db.rpc("quote_create", { p_lead_id: leadB, p_amount_net: 10, p_sent_on: today() });
    expect(note.error?.code).toBe("P0002");
    expect(quote.error?.code).toBe("P0002");
  });
  it("no toca presupuestos de B", async () => {
    const r1 = await userA.db.rpc("quote_update_amount", { p_quote_id: quoteB, p_amount_net: 1, p_reason: "x" });
    const r2 = await userA.db.rpc("quote_reject", { p_quote_id: quoteB });
    expect(r1.error?.code).toBe("P0002");
    expect(r2.error?.code).toBe("P0002");
  });
  it("no puede actualizar leads directamente (ni los suyos): solo por RPC", async () => {
    const { error } = await userA.db.from("leads").update({ status: "aceptado" }).eq("id", leadA);
    expect(error?.code).toBe("42501");
    const { data } = await userA.db.from("leads").update({ full_name: "X" }).eq("id", leadB).select();
    expect(data ?? []).toEqual([]);
  });
  it("no puede crear leads ni empresas", async () => {
    const lead = await userA.db.rpc("ingest_lead", { p_lead: { company_id: companyA, source: "manual", full_name: "x" } });
    expect(lead.error?.code).toBe("42501");
    const company = await userA.db.from("companies").insert({ trade_name: "Pirata" });
    expect(company.error).not.toBeNull();
  });
  it("no puede cambiar su % de comisión", async () => {
    const { data } = await userA.db.from("company_settings").update({ commission_rate: 0 }).eq("company_id", companyA).select();
    expect(data ?? []).toEqual([]);
    const { data: s } = await admin.from("company_settings").select("commission_rate").eq("company_id", companyA).single();
    expect(Number(s?.commission_rate)).toBe(0.05);
  });
  it("no puede borrar el historial", async () => {
    await userA.db.from("lead_events").delete().eq("lead_id", leadA);
    const { count } = await admin.from("lead_events").select("*", { count: "exact", head: true }).eq("lead_id", leadA);
    expect(count).toBeGreaterThan(0);
  });
  it("no puede añadirse a otra empresa", async () => {
    const { error } = await userA.db.from("company_members").insert({ company_id: companyB, user_id: userA.id, role: "company_member" });
    expect(error).not.toBeNull();
  });
  it("el titular puede invitar empleados a su empresa pero no titulares", async () => {
    const extra = await userClient("extra-a");
    const owner = await userA.db.from("company_members").insert({ company_id: companyA, user_id: extra.id, role: "company_owner" });
    expect(owner.error).not.toBeNull();
    const member = await userA.db.from("company_members").insert({ company_id: companyA, user_id: extra.id, role: "company_member" });
    expect(member.error).toBeNull();
    const byEmployee = await memberA.db.from("company_members").delete().eq("user_id", extra.id).select();
    expect(byEmployee.data ?? []).toEqual([]);
  });
  it("no puede responder a una liquidación de B", async () => {
    const { data: s } = await admin.from("settlements").insert({ company_id: companyB, period_start: "2020-01-01", period_end: "2020-01-31", status: "enviada" }).select("id").single();
    const { error } = await userA.db.rpc("settlement_respond", { p_settlement_id: s!.id, p_agree: true });
    expect(error?.code).toBe("P0002");
  });
});

describe("liquidaciones", () => {
  it("la empresa no ve sus liquidaciones en borrador, sí las enviadas", async () => {
    await admin.from("settlements").insert([
      { company_id: companyB, period_start: "2021-01-01", period_end: "2021-01-31", status: "borrador" },
      { company_id: companyB, period_start: "2021-02-01", period_end: "2021-02-28", status: "enviada" },
    ]);
    const { data } = await userB.db.from("settlements").select("status").gte("period_start", "2021-01-01").lte("period_start", "2021-12-31");
    expect(data?.map((s) => s.status)).toEqual(["enviada"]);
  });
});

describe("Storage privado", () => {
  it("un usuario no puede listar ni descargar archivos directamente", async () => {
    await admin.storage.from("presupuestos").upload(quotePath(companyB, leadB, quoteB), new Blob(["%PDF-1.4"]), { contentType: "application/pdf", upsert: true });
    const list = await userA.db.storage.from("presupuestos").list(companyB);
    expect(list.data ?? []).toEqual([]);
    const own = await userB.db.storage.from("presupuestos").download(quotePath(companyB, leadB, quoteB));
    expect(own.data).toBeNull(); // ni siquiera el dueño: solo con URL firmada emitida por el servidor
  });
});
