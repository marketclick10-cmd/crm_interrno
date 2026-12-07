import type { Json } from "@/lib/database.types";
import { normalizePhone } from "@/lib/domain/phone";
import { normalizeEmail } from "@/lib/domain/names";
import { TIME_ZONE } from "@/lib/domain/dates";

/**
 * Reservas de Cal.com → leads del CRM.
 * Cal.com manda { triggerEvent, createdAt, payload: { uid, type, startTime, responses, attendees, tracking, metadata… } }.
 * Las respuestas pueden venir como valor suelto o como { label, value }.
 */
export type CalTrigger = "BOOKING_CREATED" | "BOOKING_RESCHEDULED" | "BOOKING_CANCELLED" | "PING" | string;

export interface CalEvent {
  trigger: CalTrigger;
  uid: string | null;
  /** Reserva original cuando es una reprogramación. */
  rescheduledFrom: string | null;
  eventSlug: string | null;
  startTime: string | null;
  payload: Record<string, unknown>;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === "object" && !Array.isArray(v) && "value" in (v as object)) return str((v as { value: unknown }).value);
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join(", ") || null;
  const s = String(v).trim();
  return s ? s : null;
};

export function parseCalEvent(json: unknown): CalEvent {
  const ev = obj(json);
  const p = obj(ev.payload);
  return {
    trigger: String(ev.triggerEvent ?? ""),
    uid: str(p.uid),
    rescheduledFrom: str(p.rescheduleUid) ?? str(p.fromReschedule),
    eventSlug: str(p.type) ?? str(obj(p.eventType).slug),
    startTime: str(p.startTime),
    payload: p,
  };
}

/** Fecha y hora de la llamada en Madrid, p. ej. «martes, 9 de diciembre de 2026, 10:30». */
export function formatCallTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

/** Respuestas que ya se guardan en su propio campo (no se repiten en «respuestas»). */
const STANDARD = new Set(["name", "email", "attendeePhoneNumber", "telefono", "phone", "location", "guests", "rescheduleReason"]);

export interface CalLeadContext {
  companyId: string;
  connectionId: string;
  formName: string | null;
}

/** Reserva creada → payload de `ingest_lead()`. */
export function calBookingToIngest(event: CalEvent, ctx: CalLeadContext): Record<string, Json> {
  const p = event.payload;
  const responses = obj(p.responses);
  const attendee = obj(Array.isArray(p.attendees) ? p.attendees[0] : null);
  const tracking = { ...obj(p.metadata), ...obj(p.tracking) };

  const name = str(responses.name) ?? str(attendee.name);
  const email = str(responses.email) ?? str(attendee.email);
  const phoneRaw = str(responses.attendeePhoneNumber) ?? str(responses.telefono) ?? str(responses.phone)
    ?? str(attendee.phoneNumber) ?? str(p.smsReminderNumber);

  const answers: Array<{ pregunta: string; respuesta: string }> = [];
  const when = formatCallTime(event.startTime);
  if (when) answers.push({ pregunta: "Llamada reservada", respuesta: when });
  for (const [key, raw] of Object.entries(responses)) {
    if (STANDARD.has(key)) continue;
    const value = str(raw);
    if (!value) continue;
    const label = str(obj(raw).label) ?? (key === "notes" ? "Notas" : key);
    answers.push({ pregunta: label, respuesta: value.slice(0, 2000) });
  }
  const utm = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]
    .map((k) => [k, str(tracking[k])] as const)
    .filter(([, v]) => v);
  if (utm.length) answers.push({ pregunta: "Origen (UTM)", respuesta: utm.map(([k, v]) => `${k}=${v}`).join(" · ") });

  const createdAt = str(p.createdAt);
  return {
    company_id: ctx.companyId,
    connection_id: ctx.connectionId,
    source: "calendario",
    provider: "calcom",
    external_id: event.uid,
    external_created_at: createdAt && !Number.isNaN(new Date(createdAt).getTime()) ? new Date(createdAt).toISOString() : null,
    external_form_id: event.eventSlug,
    form_name: ctx.formName,
    // utm_content identifica el anuncio (p. ej. «video1» = AD01).
    ad_name: str(tracking.utm_content),
    is_organic: !str(tracking.utm_source),
    full_name: name,
    phone_e164: normalizePhone(phoneRaw),
    phone_raw: phoneRaw,
    email: normalizeEmail(email),
    form_answers: answers,
    raw_payload: p as Json,
  };
}
