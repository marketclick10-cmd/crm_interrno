import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import { verifyMetaSignature } from "./signature";
import { parseLeadgenWebhook } from "./webhook";

/**
 * Recepción del webhook (separada de la ruta para poder probarla):
 *  1. valida la firma con el App Secret (si no coincide → 401, no se guarda nada);
 *  2. guarda el evento en bruto (prueba de origen con fecha de llegada);
 *  3. encola un trabajo por lead, con dedupe por leadgen_id (Meta reenvía eventos).
 * Devuelve rápido: la lectura del lead en la Graph API se hace después.
 */
export async function receiveMetaWebhook(
  admin: SupabaseClient<Database>,
  rawBody: Uint8Array,
  signature: string | null,
  appSecret: string,
): Promise<{ status: number; leadgenIds: string[] }> {
  if (!(await verifyMetaSignature(rawBody, signature, appSecret))) return { status: 401, leadgenIds: [] };

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return { status: 400, leadgenIds: [] };
  }
  const notifications = parseLeadgenWebhook(json);

  const { error } = await admin
    .from("inbound_webhook_events")
    .insert({ provider: "meta", signature_valid: true, payload: (json ?? {}) as NonNullable<Json>, processed_at: notifications.length ? null : new Date().toISOString() });
  if (error) throw error;

  if (notifications.length) {
    const { error: jobErr } = await admin.from("jobs").upsert(
      notifications.map((n) => ({
        kind: "meta_fetch_lead",
        payload: { leadgenId: n.leadgenId, pageId: n.pageId, formId: n.formId, adId: n.adId, createdTime: n.createdTime },
        dedupe_key: `meta_fetch_lead:${n.leadgenId}`,
      })),
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    );
    if (jobErr) throw jobErr;
  }
  return { status: 200, leadgenIds: notifications.map((n) => n.leadgenId) };
}
