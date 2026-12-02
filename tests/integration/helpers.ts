import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Utilidades para tests de integración contra el Supabase LOCAL (`npx supabase start`).
 * Cada ejecución crea sus propias empresas y usuarios con un sufijo único.
 */
export type Db = SupabaseClient<Database>;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

if (!url?.includes("127.0.0.1") && !url?.includes("localhost")) {
  throw new Error("Los tests de integración solo se ejecutan contra Supabase local");
}

export const run = Math.random().toString(36).slice(2, 8);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin: Db = createClient<Database>(url, secretKey, opts);
export const anon: Db = createClient<Database>(url, anonKey, opts);

const PASSWORD = "test-" + run + "-Aa1!";

/** Crea un usuario y devuelve un cliente con su sesión (pasa por RLS). */
export async function userClient(label: string): Promise<{ id: string; db: Db }> {
  const email = `${label}.${run}@tests.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  const db = createClient<Database>(url, anonKey, opts);
  const { error: e2 } = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (e2) throw e2;
  return { id: data.user.id, db };
}

export async function makeCompany(name: string): Promise<string> {
  const { data, error } = await admin.from("companies").insert({ trade_name: `${name} ${run}` }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function addMember(companyId: string, userId: string, role: "company_owner" | "company_member" = "company_owner") {
  const { error } = await admin.from("company_members").insert({ company_id: companyId, user_id: userId, role });
  if (error) throw error;
}

let seq = 0;
/** Mete un lead como lo haría el webhook de Meta (cliente servidor). */
export async function ingest(companyId: string, extra: Record<string, unknown> = {}) {
  seq++;
  const { data, error } = await admin.rpc("ingest_lead", {
    p_lead: {
      company_id: companyId,
      source: "meta_webhook",
      provider: "meta",
      external_id: `7${Date.now()}${seq}`.slice(0, 18),
      full_name: `Particular ${seq}`,
      phone_e164: `+3469${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`,
      ...extra,
    },
  });
  if (error) throw error;
  return data[0];
}

export function quotePath(companyId: string, leadId: string, quoteId: string) {
  return `${companyId}/${leadId}/${quoteId}/presupuesto.pdf`;
}

export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
