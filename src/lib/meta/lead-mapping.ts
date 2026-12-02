import type { Json } from "@/lib/database.types";
import { normalizePhone } from "@/lib/domain/phone";
import { normalizeEmail } from "@/lib/domain/names";
import type { GraphLead } from "./graph";
import { recordToLead } from "./csv-import";

export interface MetaLeadContext {
  companyId: string;
  connectionId: string;
  pageId: string;
  formName?: string | null;
  source: "meta_webhook" | "meta_sync";
}

/**
 * Lead de la Graph API → payload de `ingest_lead()`.
 * field_data trae pares { name, values[] }: los campos estándar (nombre, teléfono,
 * email, ciudad, código postal) se normalizan; el resto se guarda como respuestas.
 */
export function graphLeadToIngest(lead: GraphLead, ctx: MetaLeadContext): Record<string, Json> {
  const entries: Array<[string, string]> = (lead.field_data ?? []).map((f) => [f.name, (f.values ?? []).join(", ")]);
  const mapped = recordToLead(entries);
  return {
    company_id: ctx.companyId,
    connection_id: ctx.connectionId,
    source: ctx.source,
    provider: "meta",
    external_id: String(lead.id),
    external_created_at: lead.created_time ? new Date(lead.created_time).toISOString() : null,
    external_page_id: ctx.pageId,
    external_form_id: lead.form_id ?? null,
    form_name: ctx.formName ?? null,
    campaign_id: lead.campaign_id ?? null,
    campaign_name: lead.campaign_name ?? null,
    adset_id: lead.adset_id ?? null,
    adset_name: lead.adset_name ?? null,
    ad_id: lead.ad_id ?? null,
    ad_name: lead.ad_name ?? null,
    platform: lead.platform ?? null,
    is_organic: lead.is_organic ?? null,
    full_name: mapped.full_name,
    phone_e164: normalizePhone(mapped.phone_raw),
    phone_raw: mapped.phone_raw,
    email: normalizeEmail(mapped.email),
    municipality: mapped.municipality,
    postal_code: mapped.postal_code,
    form_answers: mapped.form_answers,
    // Prueba de origen: lo que devolvió Meta, tal cual.
    raw_payload: lead as unknown as Json,
  };
}
