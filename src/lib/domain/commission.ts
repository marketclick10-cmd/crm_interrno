/**
 * Cálculo de comisiones. Debe coincidir EXACTAMENTE con la base de datos:
 *   commission_amount = round(base_amount * rate, 2)
 * Postgres redondea numeric «alejándose del cero» en el .5 (600,025 → 600,03).
 */

/** Comisión en céntimos a partir de la base en céntimos y el porcentaje (0.05 = 5 %). */
export function commissionCents(baseCents: number, rate: number): number {
  if (!Number.isInteger(baseCents) || baseCents <= 0) throw new Error("Base no válida");
  if (!(rate >= 0 && rate < 1)) throw new Error("Porcentaje no válido");
  // Se trabaja con el % en diezmilésimas (numeric(5,4)) para evitar decimales binarios.
  const rateBp = Math.round(rate * 10_000);
  const numerator = baseCents * rateBp; // céntimos × diezmilésimas
  return Math.floor((numerator + 5_000) / 10_000);
}

export function formatRate(rate: number | string): string {
  const n = typeof rate === "string" ? Number(rate) : rate;
  return `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(n * 100)} %`;
}
