import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { decryptToken } from "@/lib/crypto/token-cipher";
import {
  createGraphClient, fetchFormLeadsSince, fetchLead, resolvePageToken, MetaApiError, type GraphClient,
} from "./graph";
import { graphLeadToIngest } from "./lead-mapping";

/**
 * Lógica de servidor de la integración con Meta. Recibe sus dependencias
 * (cliente de BD con clave secreta, cliente Graph y clave de cifrado) para
 * poder probarla contra un servidor de Meta simulado.
 */
export interface MetaDeps {
  admin: SupabaseClient<Database>;
  graph: GraphClient;
  encryptionKey: string;
}

export function graphFromEnv(env: { META_GRAPH_API_VERSION: string; META_APP_SECRET?: string; META_GRAPH_BASE_URL?: string }) {
  return createGraphClient({ version: env.META_GRAPH_API_VERSION, appSecret: env.META_APP_SECRET, baseUrl: env.META_GRAPH_BASE_URL });
}

type Connection = Database["public"]["Tables"]["lead_connections"]["Row"];

async function loadConnection(deps: MetaDeps, by: { id?: string; pageId?: string }) {
  let q = deps.admin.from("lead_connections").select("*").eq("provider", "meta");
  q = by.id ? q.eq("id", by.id) : q.eq("external_account_id", by.pageId!);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data;
}

async function pageTokenFor(deps: MetaDeps, conn: Connection): Promise<string> {
  if (!conn.credentials_ciphertext) throw new Error("La conexión no tiene token guardado");
  const stored = await decryptToken(conn.credentials_ciphertext, deps.encryptionKey);
  return resolvePageToken(deps.graph, conn.external_account_id, stored);
}

/** Marca la conexión según el resultado de una llamada a Meta. */
async function recordConnectionResult(deps: MetaDeps, connId: string, err?: unknown, extra: Partial<Connection> = {}) {
  const update: Partial<Connection> = { last_checked_at: new Date().toISOString(), ...extra };
  if (!err) {
    update.status = "activa";
    update.last_error = null;
  } else if (err instanceof MetaApiError && err.isAuthError) {
    update.status = "token_caducado";
    update.last_error = `Meta rechaza el token: ${err.message}`;
  } else {
    update.status = "error";
    update.last_error = err instanceof Error ? err.message.slice(0, 500) : String(err);
  }
  await deps.admin.from("lead_connections").update(update).eq("id", connId);
}

async function formName(deps: MetaDeps, conn: Connection, formId: string | null | undefined) {
  if (!formId) return null;
  const { data } = await deps.admin
    .from("lead_connection_forms").select("name").eq("connection_id", conn.id).eq("external_form_id", formId).maybeSingle();
  if (data) return data.name;
  // Formulario nuevo de una página conectada: se registra para no perder nada y se avisa en el panel.
  await deps.admin.from("lead_connection_forms").upsert(
    { connection_id: conn.id, company_id: conn.company_id, external_form_id: formId, auto_detected: true },
    { onConflict: "connection_id,external_form_id", ignoreDuplicates: true },
  );
  return null;
}

/** Trabajo «meta_fetch_lead»: pide el lead a Meta con el leadgen_id del webhook y lo guarda. */
export async function processLeadgen(
  deps: MetaDeps,
  payload: { leadgenId: string; pageId: string; formId?: string | null },
) {
  const conn = await loadConnection(deps, { pageId: payload.pageId });
  if (!conn) throw new Error(`Página ${payload.pageId} sin conexión en la plataforma`);
  if (conn.status === "desconectada") throw new Error("Conexión desactivada");
  let lead;
  try {
    const token = await pageTokenFor(deps, conn);
    lead = await fetchLead(deps.graph, payload.leadgenId, token);
  } catch (err) {
    await recordConnectionResult(deps, conn.id, err);
    throw err;
  }
  const name = await formName(deps, conn, lead.form_id ?? payload.formId);
  const { data, error } = await deps.admin.rpc("ingest_lead", {
    p_lead: graphLeadToIngest(lead, {
      companyId: conn.company_id, connectionId: conn.id, pageId: conn.external_account_id, formName: name, source: "meta_webhook",
    }),
  });
  if (error) throw new Error(`ingest_lead: ${error.message}`);
  await recordConnectionResult(deps, conn.id);
  return data[0];
}

/**
 * Sincronización de respaldo: pide a Meta los leads recientes de cada formulario
 * activo y añade los que falten (si un webhook se perdió, aquí se recupera).
 */
export async function syncConnection(deps: MetaDeps, connectionId: string, opts: { lookbackHours?: number } = {}) {
  const conn = await loadConnection(deps, { id: connectionId });
  if (!conn || conn.status === "desconectada") return { forms: 0, fetched: 0, created: 0, newForms: 0 };
  let fetched = 0;
  let created = 0;
  let newForms = 0;
  let forms: Database["public"]["Tables"]["lead_connection_forms"]["Row"][] | null = null;
  try {
    const token = await pageTokenFor(deps, conn);
    // Formularios nuevos de la página (p. ej. de una campaña recién lanzada): se añaden solos.
    newForms = await discoverNewForms(deps, conn, token);
    ({ data: forms } = await deps.admin
      .from("lead_connection_forms").select("*").eq("connection_id", conn.id).eq("is_active", true));
    for (const form of forms ?? []) {
      // Se solapa 2 horas con la sincronización anterior; la idempotencia evita duplicados.
      // Un formulario que nunca se ha sincronizado se lee desde 30 días atrás.
      const fallback = Date.now() - Math.max(opts.lookbackHours ?? 72, form.last_sync_at ? 0 : NEW_FORM_LOOKBACK_HOURS) * 3_600_000;
      const since = Math.floor((form.last_sync_at ? new Date(form.last_sync_at).getTime() - 2 * 3_600_000 : fallback) / 1000);
      const startedAt = new Date().toISOString();
      const leads = await fetchFormLeadsSince(deps.graph, form.external_form_id, token, since);
      fetched += leads.length;
      for (const lead of leads) {
        const { data, error } = await deps.admin.rpc("ingest_lead", {
          p_lead: graphLeadToIngest({ ...lead, form_id: lead.form_id ?? form.external_form_id }, {
            companyId: conn.company_id, connectionId: conn.id, pageId: conn.external_account_id, formName: form.name, source: "meta_sync",
          }),
        });
        if (error) throw new Error(`ingest_lead: ${error.message}`);
        if (data[0].was_created) created++;
      }
      await deps.admin.from("lead_connection_forms").update({ last_sync_at: startedAt }).eq("id", form.id);
    }
    await recordConnectionResult(deps, conn.id, undefined, { last_sync_at: new Date().toISOString() });
  } catch (err) {
    await recordConnectionResult(deps, conn.id, err);
    throw err;
  }
  return { forms: forms?.length ?? 0, fetched, created, newForms };
}

/** Horas hacia atrás al leer por primera vez un formulario. */
export const NEW_FORM_LOOKBACK_HOURS = 30 * 24;

/**
 * Pide a Meta los formularios de la página y da de alta los activos que no
 * conocíamos. Si Meta falla aquí no se corta la sincronización: se sigue con
 * los formularios ya conocidos. Devuelve cuántos se han añadido.
 */
async function discoverNewForms(deps: MetaDeps, conn: Connection, token: string): Promise<number> {
  let pageForms: Array<{ id: string; name: string; status?: string }>;
  try {
    const res = await deps.graph.get<{ data: Array<{ id: string; name: string; status?: string }> }>(
      `${conn.external_account_id}/leadgen_forms`, token, { fields: "id,name,status", limit: 100 },
    );
    pageForms = res.data ?? [];
  } catch (err) {
    console.warn("[meta] no se pudieron listar los formularios", conn.id, err instanceof Error ? err.message : err);
    return 0;
  }
  const { data: known } = await deps.admin
    .from("lead_connection_forms").select("external_form_id").eq("connection_id", conn.id);
  const knownIds = new Set((known ?? []).map((f) => f.external_form_id));
  const missing = pageForms.filter((f) => !knownIds.has(f.id) && (f.status ?? "ACTIVE") === "ACTIVE");
  if (missing.length === 0) return 0;
  const { error } = await deps.admin.from("lead_connection_forms").upsert(
    missing.map((f) => ({
      connection_id: conn.id, company_id: conn.company_id, external_form_id: f.id, name: f.name, auto_detected: true,
    })),
    { onConflict: "connection_id,external_form_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`lead_connection_forms: ${error.message}`);
  return missing.length;
}

export interface ConnectionCheck {
  label: string;
  ok: boolean;
  detail: string;
}

/** «Probar conexión»: token, página, suscripción al webhook, formularios y último lead. */
export async function testConnection(deps: MetaDeps, connectionId: string, appId?: string): Promise<ConnectionCheck[]> {
  const conn = await loadConnection(deps, { id: connectionId });
  if (!conn) return [{ label: "Conexión", ok: false, detail: "No existe" }];
  const checks: ConnectionCheck[] = [];
  let token: string;
  try {
    token = await pageTokenFor(deps, conn);
    const page = await deps.graph.get<{ id: string; name: string }>(conn.external_account_id, token, { fields: "id,name" });
    checks.push({ label: "Token y página", ok: true, detail: `Acceso a «${page.name}» (${page.id})` });
    if (page.name !== conn.external_account_name) {
      await deps.admin.from("lead_connections").update({ external_account_name: page.name }).eq("id", conn.id);
    }
  } catch (err) {
    await recordConnectionResult(deps, conn.id, err);
    return [{ label: "Token y página", ok: false, detail: err instanceof Error ? err.message : String(err) }];
  }

  try {
    const subs = await deps.graph.get<{ data: Array<{ id: string; name?: string; subscribed_fields?: string[] }> }>(
      `${conn.external_account_id}/subscribed_apps`, token,
    );
    const ours = subs.data.find((a) => (appId ? a.id === appId : true) && a.subscribed_fields?.includes("leadgen"));
    checks.push({
      label: "Webhook (leadgen)",
      ok: Boolean(ours),
      detail: ours ? `Suscrita: ${ours.name ?? ours.id}` : "La página no está suscrita a «leadgen» con nuestra app. Pulsa «Suscribir página».",
    });
  } catch (err) {
    checks.push({ label: "Webhook (leadgen)", ok: false, detail: err instanceof Error ? err.message : String(err) });
  }

  try {
    const forms = await deps.graph.get<{ data: Array<{ id: string; name: string; status?: string }> }>(
      `${conn.external_account_id}/leadgen_forms`, token, { fields: "id,name,status", limit: 100 },
    );
    const { data: known } = await deps.admin.from("lead_connection_forms").select("external_form_id").eq("connection_id", conn.id);
    const knownIds = new Set((known ?? []).map((f) => f.external_form_id));
    const missing = forms.data.filter((f) => !knownIds.has(f.id) && (f.status ?? "ACTIVE") === "ACTIVE");
    // Altas de formularios nuevos y nombre real de los ya conocidos (p. ej. detectados por un lead).
    const toUpsert = forms.data.filter((f) => knownIds.has(f.id) || missing.includes(f));
    if (toUpsert.length) {
      await deps.admin.from("lead_connection_forms").upsert(
        toUpsert.map((f) => ({ connection_id: conn.id, company_id: conn.company_id, external_form_id: f.id, name: f.name })),
        { onConflict: "connection_id,external_form_id" },
      );
    }
    checks.push({
      label: "Formularios",
      ok: forms.data.length > 0,
      detail: `${forms.data.length} en la página${missing.length ? `, ${missing.length} añadidos ahora` : ""}`,
    });
  } catch (err) {
    checks.push({ label: "Formularios", ok: false, detail: err instanceof Error ? err.message : String(err) });
  }

  // Último lead: prueba real de que podemos leer leads (permiso leads_retrieval y acceso de CRM).
  const { data: forms } = await deps.admin.from("lead_connection_forms").select("external_form_id, name").eq("connection_id", conn.id).eq("is_active", true);
  let latest: { id: string; created_time: string; form: string | null } | null = null;
  try {
    for (const f of forms ?? []) {
      const res = await deps.graph.get<{ data: Array<{ id: string; created_time: string }> }>(
        `${f.external_form_id}/leads`, token, { fields: "id,created_time", limit: 1 },
      );
      const l = res.data[0];
      if (l && (!latest || l.created_time > latest.created_time)) latest = { ...l, form: f.name };
    }
    checks.push({
      label: "Lectura de leads",
      ok: true,
      detail: latest
        ? `Último lead en Meta: ${new Date(latest.created_time).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })} (${latest.form ?? "formulario"}, ID ${latest.id})`
        : "Permiso correcto, pero aún no hay leads en los formularios.",
    });
  } catch (err) {
    checks.push({
      label: "Lectura de leads",
      ok: false,
      detail: `${err instanceof Error ? err.message : String(err)}. Revisa el permiso leads_retrieval y el «Gestor de acceso a clientes potenciales» de la página.`,
    });
  }

  const allOk = checks.every((c) => c.ok);
  await recordConnectionResult(deps, conn.id, allOk ? undefined : new Error(checks.filter((c) => !c.ok).map((c) => c.label).join(", ") + ": revisar"));
  return checks;
}

/** Suscribe la página a nuestra app para el campo «leadgen» (POST /{page}/subscribed_apps). */
export async function subscribePage(deps: MetaDeps, connectionId: string) {
  const conn = await loadConnection(deps, { id: connectionId });
  if (!conn) throw new Error("Conexión no encontrada");
  const token = await pageTokenFor(deps, conn);
  await deps.graph.post(`${conn.external_account_id}/subscribed_apps`, token, { subscribed_fields: "leadgen" });
}

/** Comprobación diaria: ¿sigue siendo válido el token? */
export async function checkConnection(deps: MetaDeps, connectionId: string) {
  const conn = await loadConnection(deps, { id: connectionId });
  if (!conn || conn.status === "desconectada") return;
  try {
    const token = await pageTokenFor(deps, conn);
    await deps.graph.get(conn.external_account_id, token, { fields: "id" });
    await recordConnectionResult(deps, conn.id);
  } catch (err) {
    await recordConnectionResult(deps, conn.id, err);
  }
}
