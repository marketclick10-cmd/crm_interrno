import { z } from "zod";
import { normalizePhone } from "@/lib/domain/phone";
import { normalizeEmail } from "@/lib/domain/names";

const optional = (max = 200) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const phoneOptional = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const p = normalizePhone(v);
    if (!p) {
      ctx.addIssue({ code: "custom", message: "Teléfono no válido" });
      return z.NEVER;
    }
    return p;
  });

export const emailList = z
  .string()
  .optional()
  .transform((v, ctx) => {
    const parts = (v ?? "").split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    const emails = parts.map(normalizeEmail);
    if (emails.some((e) => !e)) {
      ctx.addIssue({ code: "custom", message: "Hay algún email no válido (sepáralos con comas)" });
      return z.NEVER;
    }
    return [...new Set(emails as string[])];
  });

/** «5», «5,5», «5.5» → 0.055 */
export const percent = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = Number(v.replace(",", ".").replace("%", ""));
    if (!Number.isFinite(n) || n < 0 || n >= 100) {
      ctx.addIssue({ code: "custom", message: "Porcentaje entre 0 y 99,99" });
      return z.NEVER;
    }
    return Math.round(n * 100) / 10_000;
  });

const intRange = (min: number, max: number, label: string) =>
  z.coerce.number().int(`${label}: número entero`).min(min, `${label}: mínimo ${min}`).max(max, `${label}: máximo ${max}`);

export const companyDataSchema = z.object({
  trade_name: z.string().trim().min(2, "Escribe el nombre comercial").max(120),
  legal_name: optional(200),
  tax_id: z
    .string().trim().toUpperCase().optional()
    .transform((v) => (v ? v.replace(/[\s-]/g, "") : null))
    .refine((v) => v === null || /^[A-Z0-9]{8,10}$/.test(v), "CIF/NIF no válido"),
  contact_name: optional(120),
  contact_phone: phoneOptional,
  notify_emails: emailList,
  notify_whatsapp: phoneOptional,
  service_area: optional(300),
});

export const companySettingsSchema = z.object({
  commission_rate: percent,
  attribution_window_months: intRange(1, 60, "Ventana de atribución"),
  status_update_deadline_days: intRange(1, 60, "Plazo de actualización"),
  escalation_days: intRange(1, 60, "Días hasta la alerta"),
  quote_followup_days: intRange(1, 120, "Seguimiento de presupuestos"),
  known_contact_window_hours: intRange(1, 720, "Plazo «Ya era cliente»"),
  retention_months: intRange(6, 120, "Conservación de datos"),
});

export const inviteSchema = z.object({
  email: z.email("Email no válido").transform((e) => e.toLowerCase()),
  full_name: z.string().trim().min(2, "Escribe el nombre").max(120),
});
