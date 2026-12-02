import { toMadridDate } from "./dates";

/**
 * Un presupuesto aceptado genera comisión si la fecha de aceptación (día, en Madrid)
 * es anterior o igual al fin de la ventana de atribución del lead.
 * Espejo de `quote_accept()` en la base de datos.
 */
export function isWithinAttribution(acceptedOn: string, attributionEndsAt: string | Date): boolean {
  return acceptedOn <= toMadridDate(attributionEndsAt);
}

/** Fin de la ventana: inicio + N meses (misma aritmética que Postgres para fechas de fin de mes). */
export function attributionEnd(start: Date, months: number): Date {
  const d = new Date(start.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}
