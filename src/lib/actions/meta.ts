"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/server-env";
import { encryptToken, tokenHint } from "@/lib/crypto/token-cipher";
import { metaDeps } from "@/lib/meta/runtime";
import { subscribePage, syncConnection, testConnection, type ConnectionCheck } from "@/lib/meta/service";
import { MetaApiError } from "@/lib/meta/graph";
import type { Database } from "@/lib/database.types";
import { normalizeCampaign } from "@/lib/domain/campaign";
import { dbErrorMessage, fail, fromZodError, ok, type ActionState } from "./result";

const metaId = z.string().trim().regex(/^\d{5,25}$/, "Debe ser un ID numérico de Meta");

/** Formularios: uno por línea, «ID» o «ID Nombre del formulario». */
function parseForms(text: string): Array<{ id: string; name: string | null }> | null {
  const out: Array<{ id: string; name: string | null }> = [];
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^(\d{5,25})(?:[\s;,|-]+(.+))?$/.exec(line);
    if (!m) return null;
    out.push({ id: m[1], name: m[2]?.trim() || null });
  }
  return out;
}

async function audit(action: string, connectionId: string, companyId: string, after?: Record<string, unknown>) {
  const viewer = await requireAgency();
  await metaDeps().admin.from("audit_log").insert({
    actor_id: viewer.id, actor_kind: "agencia", action, entity_type: "lead_connection",
    entity_id: connectionId, company_id: companyId, after: (after ?? null) as never,
  });
}

/**
 * Guarda la conexión de una empresa con su página de Facebook. El token se cifra
 * en el servidor y se escribe con la clave secreta: nunca vuelve al navegador.
 */
export async function saveMetaConnection(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const parsed = z
    .object({
      company_id: z.uuid(),
      connection_id: z.uuid().optional(),
      page_id: metaId,
      page_name: z.string().trim().max(200).optional(),
      token: z.string().trim().max(1000).optional(),
      forms: z.string().max(5000).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const forms = parseForms(d.forms ?? "");
  if (forms === null) return fail("Revisa los formularios: un ID numérico por línea (opcionalmente seguido del nombre).", { forms: ["Formato no válido"] });

  const key = serverEnv().TOKEN_ENCRYPTION_KEY;
  if (!key) return fail("Falta configurar TOKEN_ENCRYPTION_KEY en el servidor.");
  const deps = metaDeps();

  const { data: samePage } = await deps.admin
    .from("lead_connections").select("id, company_id").eq("provider", "meta").eq("external_account_id", d.page_id).maybeSingle();
  if (samePage && samePage.company_id !== d.company_id) {
    return fail("Esa página ya está conectada a otra empresa.", { page_id: ["Página ya conectada a otra empresa"] });
  }

  // Corregir el ID de página de una conexión existente (solo si aún no tiene leads).
  let existing = samePage;
  let pageChanged = false;
  if (d.connection_id) {
    const { data: current } = await deps.admin
      .from("lead_connections").select("id, company_id, external_account_id").eq("id", d.connection_id).maybeSingle();
    if (!current || current.company_id !== d.company_id) return fail("Conexión no válida.");
    if (current.external_account_id !== d.page_id) {
      if (samePage) return fail("Esa página ya tiene otra conexión en esta empresa.", { page_id: ["Página ya conectada"] });
      const { count } = await deps.admin
        .from("leads").select("id", { count: "exact", head: true }).eq("connection_id", current.id);
      if ((count ?? 0) > 0) {
        return fail("Esta conexión ya tiene leads: no se puede cambiar la página. Crea una conexión nueva.", { page_id: ["Con leads"] });
      }
      pageChanged = true;
    }
    existing = { id: current.id, company_id: current.company_id };
  }
  if (!existing && !d.token) return fail("Pega el token de acceso.", { token: ["Obligatorio la primera vez"] });

  const values: Database["public"]["Tables"]["lead_connections"]["Insert"] = {
    company_id: d.company_id, provider: "meta", external_account_id: d.page_id,
    external_account_name: d.page_name || null,
  };
  if (pageChanged) {
    values.status = "pendiente";
    values.last_error = null;
  }
  if (d.token) {
    values.credentials_ciphertext = await encryptToken(d.token, key);
    values.credentials_hint = tokenHint(d.token);
    values.status = "pendiente";
    values.last_error = null;
  }
  const { data: conn, error } = existing
    ? await deps.admin.from("lead_connections").update(values).eq("id", existing.id).select("id").single()
    : await deps.admin.from("lead_connections").insert(values).select("id").single();
  if (error) return fail(dbErrorMessage(error));

  // Los formularios eran de la página anterior.
  if (pageChanged) {
    const { error: dErr } = await deps.admin.from("lead_connection_forms").delete().eq("connection_id", conn.id);
    if (dErr) return fail(dbErrorMessage(dErr));
  }

  if (forms.length) {
    const { error: fErr } = await deps.admin.from("lead_connection_forms").upsert(
      forms.map((f) => ({ connection_id: conn.id, company_id: d.company_id, external_form_id: f.id, name: f.name, is_active: true })),
      { onConflict: "connection_id,external_form_id" },
    );
    if (fErr) return fail(dbErrorMessage(fErr));
  }
  await audit(d.token ? "connection.token_update" : "connection.update", conn.id, d.company_id, { page_id: d.page_id, forms: forms.length });
  revalidatePath(`/agencia/empresas/${d.company_id}`, "layout");
  return ok(d.token || pageChanged ? "Conexión guardada. Ahora pulsa «Probar conexión»." : "Conexión guardada.");
}

function metaMessage(err: unknown): string {
  if (err instanceof MetaApiError) {
    if (err.isAuthError) return `Meta rechaza el token o faltan permisos (${err.message}).`;
    return `Meta respondió: ${err.message}`;
  }
  return err instanceof Error ? err.message : "Error desconocido";
}

export async function testMetaConnection(connectionId: string): Promise<{ checks: ConnectionCheck[] }> {
  await requireAgency();
  const checks = await testConnection(metaDeps(), z.uuid().parse(connectionId), serverEnv().META_APP_ID);
  revalidatePath("/agencia", "layout");
  return { checks };
}

export async function subscribeMetaPage(connectionId: string): Promise<{ ok: boolean; message: string }> {
  await requireAgency();
  try {
    await subscribePage(metaDeps(), z.uuid().parse(connectionId));
    return { ok: true, message: "Página suscrita a «leadgen». Los leads nuevos llegarán al momento." };
  } catch (err) {
    return { ok: false, message: metaMessage(err) };
  }
}

export async function syncMetaNow(connectionId: string): Promise<{ ok: boolean; message: string }> {
  await requireAgency();
  try {
    const r = await syncConnection(metaDeps(), z.uuid().parse(connectionId), { lookbackHours: 24 * 30 });
    revalidatePath("/agencia", "layout");
    return { ok: true, message: `Sincronizado: ${r.forms} formularios, ${r.fetched} leads en Meta, ${r.created} nuevos guardados.` };
  } catch (err) {
    return { ok: false, message: metaMessage(err) };
  }
}

export async function setFormActive(formData: FormData) {
  await requireAgency();
  const id = z.uuid().parse(formData.get("form_id"));
  const active = formData.get("active") === "1";
  const supabase = await createClient();
  await supabase.from("lead_connection_forms").update({ is_active: active }).eq("id", id);
  revalidatePath("/agencia", "layout");
}

/** Campaña asignada a un formulario de Meta: se aplica a sus leads (salvo los que tengan campaña de Meta o puesta a mano). */
export async function setFormCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const id = z.uuid().safeParse(formData.get("form_id"));
  if (!id.success) return fail("Formulario no válido.");
  const campaign = normalizeCampaign(formData.get("campaign"));
  if (campaign && typeof campaign === "object") return fail(campaign.error);
  const supabase = await createClient();
  const { error } = await supabase.from("lead_connection_forms").update({ campaign_label: campaign }).eq("id", id.data);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/agencia", "layout");
  return ok(campaign ? "Campaña guardada y aplicada a los leads de este formulario." : "Se usará el nombre del formulario como campaña.");
}

export async function disconnectMeta(formData: FormData) {
  await requireAgency();
  const id = z.uuid().parse(formData.get("connection_id"));
  const deps = metaDeps();
  const { data } = await deps.admin
    .from("lead_connections")
    .update({ status: "desconectada", credentials_ciphertext: null, credentials_hint: null })
    .eq("id", id).select("company_id").single();
  if (data) await audit("connection.disconnect", id, data.company_id);
  revalidatePath("/agencia", "layout");
}
