/** Fechas: todo se muestra y se calcula en hora peninsular española. */
export const TIME_ZONE = "Europe/Madrid";

const dateFmt = new Intl.DateTimeFormat("es-ES", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("es-ES", {
  timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const monthFmt = new Intl.DateTimeFormat("es-ES", { timeZone: TIME_ZONE, month: "long", year: "numeric" });
const isoDateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

type DateInput = string | number | Date;
const toDate = (d: DateInput) => (d instanceof Date ? d : new Date(d));

/** «02/12/2026». Para columnas `date` de Postgres («2026-12-02») no se aplica zona horaria. */
export function formatDate(d: DateInput): string {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split("-");
    return `${day}/${m}/${y}`;
  }
  return dateFmt.format(toDate(d));
}

/** «02/12/2026, 10:45» */
export function formatDateTime(d: DateInput): string {
  return dateTimeFmt.format(toDate(d));
}

/** «diciembre de 2026» */
export function formatMonth(d: DateInput): string {
  return monthFmt.format(toDate(d));
}

/** Fecha de hoy en Madrid como «YYYY-MM-DD». */
export function todayMadrid(now: Date = new Date()): string {
  return isoDateFmt.format(now);
}

/** Fecha (YYYY-MM-DD) en Madrid de un instante. */
export function toMadridDate(d: DateInput): string {
  return isoDateFmt.format(toDate(d));
}

/** Hace cuánto, en lenguaje natural corto: «hace 5 min», «hace 3 h», «hace 2 días». */
export function timeAgo(d: DateInput, now: Date = new Date()): string {
  const diffMs = now.getTime() - toDate(d).getTime();
  const min = Math.round(diffMs / 60_000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return `hace ${days} ${days === 1 ? "día" : "días"}`;
  return formatDate(d);
}

/** Primer día del mes (en Madrid) como instante ISO, para filtrar «este mes». */
export function startOfMonthMadridISO(now: Date = new Date()): string {
  const [y, m] = todayMadrid(now).split("-").map(Number);
  // Offset de Madrid ese día: se calcula comparando la hora local y UTC.
  const probe = new Date(Date.UTC(y, m - 1, 1, 12));
  const madridHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hour12: false }).format(probe));
  const offsetH = madridHour - 12;
  return new Date(Date.UTC(y, m - 1, 1, -offsetH)).toISOString();
}
