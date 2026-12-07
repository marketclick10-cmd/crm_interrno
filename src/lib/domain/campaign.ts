/** Valor del filtro de campaña que significa «leads sin campaña». */
export const NO_CAMPAIGN = "__sin__";

/** Texto que se muestra para la campaña de un lead. */
export function campaignLabel(campaign: string | null | undefined): string {
  const c = campaign?.trim();
  return c ? c : "Sin campaña";
}

/** Normaliza lo que escribe la agencia: espacios fuera, vacío = null, máximo 120 caracteres. */
export function normalizeCampaign(input: unknown): string | null | { error: string } {
  if (typeof input !== "string") return null;
  const c = input.replace(/\s+/g, " ").trim();
  if (!c) return null;
  if (c.length > 120) return { error: "Máximo 120 caracteres" };
  return c;
}
