import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";
import { hmacSha256Hex, timingSafeEqual } from "@/lib/crypto/encoding";
import { calBookingToIngest, formatCallTime, parseCalEvent } from "./booking";

/** Cal.com firma el cuerpo EXACTO con HMAC-SHA256 (hex) en la cabecera X-Cal-Signature-256. */
export async function verifyCalSignature(rawBody: Uint8Array | string, header: string | null | undefined, secret: string) {
  if (!header || !secret) return false;
  const sig = header.trim().toLowerCase().replace(/^sha256=/, "");
  if (!/^[0-9a-f]{64}$/.test(sig)) return false;
  return timingSafeEqual(await hmacSha256Hex(secret, rawBody), sig);
}

export interface CalWebhookResult {
  status: number;
  body: Record<string, unknown>;
  /** Lead creado (para procesar sus avisos justo después de responder). */
  createdLeadId?: string;
}

/**
 * Recepción del webhook de Cal.com:
 *  1. valida la firma (si no coincide → 401 y no se guarda nada);
 *  2. guarda el evento en bruto;
 *  3. reserva creada → lead (idempotente por uid); reprogramada o cancelada → nota en el historial.
 * Un evento de Cal.com que no está configurado en el CRM se responde con 200 para que no lo reintente.
 */
export async function receiveCalWebhook(
  admin: SupabaseClient<Database>,
  rawBody: Uint8Array,
  signature: string | null,
  secret: string,
): Promise<CalWebhookResult> {
  if (!(await verifyCalSignature(rawBody, signature, secret))) return { status: 401, body: { error: "firma" } };

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return { status: 400, body: { error: "json" } };
  }
  const event = parseCalEvent(json);
  if (event.trigger === "PING") return { status: 200, body: { ok: true, ping: true } };

  const { data: stored, error: storeErr } = await admin
    .from("inbound_webhook_events")
    .insert({ provider: "calcom", signature_valid: true, payload: (json ?? {}) as NonNullable<Json> })
    .select("id").single();
  if (storeErr) throw storeErr;
  const finish = async (body: Record<string, unknown>, error?: string) => {
    await admin.from("inbound_webhook_events")
      .update({ processed_at: new Date().toISOString(), error: error ?? null }).eq("id", stored.id);
    return body;
  };

  if (!event.uid) return { status: 200, body: await finish({ ok: true, ignorado: "sin uid" }, "sin uid") };

  // Reprogramación de una reserva que ya es lead: se anota, no se crea otro lead.
  if (event.trigger === "BOOKING_RESCHEDULED" && event.rescheduledFrom) {
    const when = formatCallTime(event.startTime);
    const { data: leadId, error } = await admin.rpc("lead_external_note", {
      p_provider: "calcom", p_external_id: event.rescheduledFrom,
      p_note: `Ha cambiado la llamada${when ? ` al ${when}` : ""} (Cal.com).`,
      p_metadata: { calcom_uid: event.uid, start_time: event.startTime },
    });
    if (error) throw new Error(`lead_external_note: ${error.message}`);
    if (leadId) return { status: 200, body: await finish({ ok: true, lead_id: leadId, reprogramada: true }) };
    // Si la reserva original no estaba en el CRM, se trata como una reserva nueva.
  }

  if (event.trigger === "BOOKING_CANCELLED") {
    const { data: leadId, error } = await admin.rpc("lead_external_note", {
      p_provider: "calcom", p_external_id: event.uid,
      p_note: "Ha cancelado la llamada reservada (Cal.com).", p_metadata: { calcom_uid: event.uid },
    });
    if (error) throw new Error(`lead_external_note: ${error.message}`);
    return { status: 200, body: await finish({ ok: true, lead_id: leadId ?? null, cancelada: true }) };
  }

  if (event.trigger !== "BOOKING_CREATED" && event.trigger !== "BOOKING_RESCHEDULED") {
    return { status: 200, body: await finish({ ok: true, ignorado: event.trigger }) };
  }

  // ¿A qué empresa y campaña va este evento de Cal.com?
  const { data: forms, error: formErr } = await admin
    .from("lead_connection_forms")
    .select("name, is_active, lead_connections!inner(id, company_id, provider, status)")
    .eq("external_form_id", event.eventSlug ?? "")
    .eq("lead_connections.provider", "calcom");
  if (formErr) throw formErr;
  const form = (forms ?? []).find((f) => f.is_active && f.lead_connections.status !== "desconectada");
  if (!form) {
    const msg = `Evento de Cal.com «${event.eventSlug ?? "?"}» sin configurar en el CRM`;
    return { status: 200, body: await finish({ ok: true, ignorado: msg }, msg) };
  }

  const { data, error } = await admin.rpc("ingest_lead", {
    p_lead: calBookingToIngest(event, {
      companyId: form.lead_connections.company_id, connectionId: form.lead_connections.id, formName: form.name,
    }),
  });
  if (error) throw new Error(`ingest_lead: ${error.message}`);
  const r = data[0];
  await admin.from("lead_connections")
    .update({ last_lead_at: new Date().toISOString(), status: "activa", last_error: null })
    .eq("id", form.lead_connections.id);
  return {
    status: 200,
    body: await finish({ ok: true, lead_id: r.lead_id, nuevo: r.was_created, duplicado: r.is_duplicate }),
    createdLeadId: r.was_created ? r.lead_id : undefined,
  };
}
