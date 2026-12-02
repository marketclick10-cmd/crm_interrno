import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/** Normaliza un teléfono a E.164 (+34600111222). España por defecto. Null si no es válido. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^00/, "+");
  if (!cleaned) return null;
  const parsed = parsePhoneNumberFromString(cleaned, "ES");
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/** «+34 600 11 12 22» → formato legible. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.country === "ES" ? parsed.formatNational() : parsed.formatInternational();
}

export function telHref(e164: string): string {
  return `tel:${e164}`;
}

/** Enlace de WhatsApp con mensaje inicial opcional. */
export function whatsappHref(e164: string, text?: string): string {
  const digits = e164.replace(/\D/g, "");
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
