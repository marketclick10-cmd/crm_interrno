/**
 * Dinero. En la base de datos los importes son numeric(12,2) en euros; en
 * TypeScript se operan en céntimos (enteros) para no arrastrar errores de coma flotante.
 */

const eurFormatter = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

/** Euros (number o string de Postgres) → céntimos. */
export function toCents(value: number | string): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) throw new Error(`Importe no válido: ${value}`);
  return Math.round(n * 100);
}

/** Céntimos → string decimal para enviar a Postgres ("1234.56"). */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Formato de España: 1.234,56 € */
export function formatEuros(value: number | string, { fromCents = false } = {}): string {
  const cents = fromCents ? Number(value) : toCents(value);
  // Intl usa espacio fino antes del €; se normaliza a espacio normal irrompible.
  return eurFormatter.format(cents / 100).replace(/ /g, " ");
}

/**
 * Interpreta lo que escribe una persona en España: «1.234,56», «1234,56», «1234.56»,
 * «1 234,56 €». Devuelve céntimos o null si no es un importe válido.
 */
export function parseEurosInput(input: string): number | null {
  const s = input.trim().replace(/€/g, "").replace(/[\s\u00a0\u202f]/g, "");
  if (!s || !/^[\d.,]+$/.test(s)) return null;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  // 1. ¿Cuál es el separador decimal?
  let dec: "," | "." | null = null;
  if (hasComma && hasDot) dec = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
  else if (hasComma) dec = s.split(",").length === 2 ? "," : null;
  else if (hasDot) {
    // «1.234» en España es mil doscientos treinta y cuatro; «12.5» es un decimal.
    const parts = s.split(".");
    dec = parts.length === 2 && (parts[1].length !== 3 || parts[0] === "0") ? "." : null;
  }
  const thousands = dec === "," ? "." : dec === "." ? "," : hasDot ? "." : ",";

  // 2. Partes entera y decimal.
  let intPart = s;
  let decPart: string | undefined;
  if (dec) {
    const idx = s.lastIndexOf(dec);
    intPart = s.slice(0, idx);
    decPart = s.slice(idx + 1);
    if (intPart.includes(dec)) return null;
  }
  if (intPart.includes(thousands)) {
    const groups = new RegExp(`^\\d{1,3}(\\${thousands}\\d{3})+$`);
    if (!groups.test(intPart)) return null;
    intPart = intPart.split(thousands).join("");
  }
  if (!/^\d+$/.test(intPart)) return null;
  if (decPart !== undefined && !/^\d{1,2}$/.test(decPart)) return null;
  return Number(intPart) * 100 + (decPart ? Number(decPart.padEnd(2, "0")) : 0);
}
