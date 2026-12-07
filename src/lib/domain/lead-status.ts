import type { Database } from "@/lib/database.types";

export type LeadStatus = Database["public"]["Enums"]["lead_status"];
export type DiscardReason = Database["public"]["Enums"]["discard_reason"];
export type RejectionReason = Database["public"]["Enums"]["rejection_reason"];
export type LeadSource = Database["public"]["Enums"]["lead_source"];

export const LEAD_STATUSES: readonly LeadStatus[] = [
  "nuevo", "contactado", "visita_programada", "presupuesto_enviado",
  "aceptado", "rechazado", "no_contesta", "descartado",
] as const;

export const STATUS_LABEL: Record<LeadStatus, string> = {
  nuevo: "Nuevo",
  contactado: "Contactado",
  visita_programada: "Visita programada",
  presupuesto_enviado: "Presupuesto enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
  no_contesta: "No contesta",
  descartado: "Descartado",
};

/** Clases de Tailwind para la etiqueta de estado (definidas en globals.css). */
export const STATUS_TONE: Record<LeadStatus, string> = {
  nuevo: "tone-blue",
  contactado: "tone-indigo",
  visita_programada: "tone-violet",
  presupuesto_enviado: "tone-amber",
  aceptado: "tone-green",
  rechazado: "tone-red",
  no_contesta: "tone-gray",
  descartado: "tone-gray",
};

export const DISCARD_REASON_LABEL: Record<DiscardReason, string> = {
  ya_era_cliente: "Ya era cliente",
  spam_o_datos_falsos: "Spam o datos falsos",
  fuera_de_zona: "Fuera de zona",
  no_es_su_servicio: "No es nuestro servicio",
  otro: "Otro motivo",
};

export const REJECTION_REASON_LABEL: Record<RejectionReason, string> = {
  precio: "Precio",
  eligio_otra_empresa: "Eligió otra empresa",
  pospone_o_no_hace_obra: "Pospone o no hace la obra",
  plazos: "Plazos",
  otro: "Otro motivo",
};

export const SOURCE_LABEL: Record<LeadSource, string> = {
  meta_webhook: "Meta (al momento)",
  meta_sync: "Meta (sincronización)",
  csv_import: "Importación CSV",
  manual: "Alta manual",
  calendario: "Reserva de llamada (Cal.com)",
};

/** Estados «abiertos»: el reformista debe actualizarlos en plazo. */
export const OPEN_STATUSES: readonly LeadStatus[] = ["nuevo", "contactado", "visita_programada", "presupuesto_enviado"];

export interface TransitionContext {
  isAgency: boolean;
  hasQuote: boolean;
}

/**
 * Estados a los que se puede pasar a mano desde la ficha. Es un espejo de
 * `lead_change_status()` en la base de datos (que es quien manda): aquí solo
 * sirve para no ofrecer botones que van a dar error.
 *  · «aceptado» nunca se elige a mano: sale de aceptar un presupuesto.
 *  · «presupuesto_enviado» solo si ya hay algún presupuesto.
 *  · Un lead aceptado solo lo cambia la agencia.
 */
export function allowedTargets(from: LeadStatus, ctx: TransitionContext): LeadStatus[] {
  if (from === "aceptado" && !ctx.isAgency) return [];
  return LEAD_STATUSES.filter((to) => {
    if (to === "aceptado") return false;
    if (to === "nuevo") return ctx.isAgency && from !== "nuevo";
    if (to === "presupuesto_enviado" && !ctx.hasQuote) return false;
    if (to === from) return to === "descartado" || to === "rechazado"; // cambiar el motivo
    return true;
  });
}

export function needsReason(to: LeadStatus): "discard" | "rejection" | null {
  if (to === "descartado") return "discard";
  if (to === "rechazado") return "rejection";
  return null;
}

/** ¿Se puede marcar «Ya era cliente» todavía? (regla de las 48 h, configurable) */
export function canMarkKnownClient(
  receivedAt: string | Date,
  windowHours: number,
  isAgency: boolean,
  now: Date = new Date(),
): boolean {
  if (isAgency) return true;
  const limit = new Date(receivedAt).getTime() + windowHours * 3_600_000;
  return now.getTime() <= limit;
}

/** Horas que quedan para poder marcar «Ya era cliente» (0 si ya pasó). */
export function knownClientHoursLeft(receivedAt: string | Date, windowHours: number, now: Date = new Date()): number {
  const limit = new Date(receivedAt).getTime() + windowHours * 3_600_000;
  return Math.max(0, Math.ceil((limit - now.getTime()) / 3_600_000));
}
