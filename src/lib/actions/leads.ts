"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { centsToDecimal, parseEurosInput } from "@/lib/domain/money";
import { todayMadrid } from "@/lib/domain/dates";
import { LEAD_STATUSES } from "@/lib/domain/lead-status";
import { dbErrorMessage, fail, fromZodError, ok, type ActionState } from "./result";

/**
 * Acciones sobre un lead. Todas usan el cliente del usuario: los permisos y las
 * reglas (48 h, motivos, archivo obligatorio…) los aplica la base de datos.
 */

const uuid = z.uuid("Identificador no válido");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const euros = z
  .string()
  .transform((v, ctx) => {
    const cents = parseEurosInput(v);
    if (cents === null || cents <= 0) {
      ctx.addIssue({ code: "custom", message: "Escribe el importe sin IVA, por ejemplo 12.500,00" });
      return z.NEVER;
    }
    return centsToDecimal(cents);
  });
const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`).optional().transform((v) => (v ? v : undefined));

function refreshLead(leadId: string) {
  revalidatePath(`/panel/leads/${leadId}`);
  revalidatePath(`/agencia/leads/${leadId}`);
  revalidatePath("/panel", "layout");
  revalidatePath("/agencia", "layout");
}

const changeStatusSchema = z.object({
  leadId: uuid,
  to: z.enum(LEAD_STATUSES as [string, ...string[]]),
  discardReason: z.enum(["ya_era_cliente", "spam_o_datos_falsos", "fuera_de_zona", "no_es_su_servicio", "otro"]).optional(),
  rejectionReason: z.enum(["precio", "eligio_otra_empresa", "pospone_o_no_hace_obra", "plazos", "otro"]).optional(),
  note: optionalText(2000),
});

export async function changeLeadStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = changeStatusSchema.safeParse({
    leadId: formData.get("leadId"),
    to: formData.get("to"),
    discardReason: formData.get("discardReason") || undefined,
    rejectionReason: formData.get("rejectionReason") || undefined,
    note: formData.get("note") ?? undefined,
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("lead_change_status", {
    p_lead_id: d.leadId,
    p_to: d.to as (typeof LEAD_STATUSES)[number],
    p_discard_reason: d.to === "descartado" ? d.discardReason : undefined,
    p_rejection_reason: d.to === "rechazado" ? d.rejectionReason : undefined,
    p_note: d.note,
  });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(d.leadId);
  return ok("Estado actualizado.");
}

export async function addLeadNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ leadId: uuid, note: z.string().trim().min(1, "Escribe la nota").max(4000) })
    .safeParse({ leadId: formData.get("leadId"), note: formData.get("note") });
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("lead_add_note", { p_lead_id: parsed.data.leadId, p_note: parsed.data.note });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(parsed.data.leadId);
  return ok("Nota guardada.");
}

// ---------------------------------------------------------------------------
// Presupuestos
// ---------------------------------------------------------------------------
const createQuoteSchema = z.object({
  leadId: uuid,
  amount: euros,
  sentOn: isoDate.refine((d) => d <= todayMadrid(), "La fecha no puede ser futura"),
  label: optionalText(120),
  notes: optionalText(2000),
});

export async function createQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createQuoteSchema.safeParse({
    leadId: formData.get("leadId"),
    amount: formData.get("amount"),
    sentOn: formData.get("sentOn"),
    label: formData.get("label") ?? undefined,
    notes: formData.get("notes") ?? undefined,
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("quote_create", {
    p_lead_id: d.leadId,
    p_amount_net: Number(d.amount),
    p_sent_on: d.sentOn,
    p_label: d.label,
    p_notes: d.notes,
  });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(d.leadId);
  return ok("Presupuesto añadido.", { quoteId: data.id });
}

const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const MAX_BYTES = 15 * 1024 * 1024;

/**
 * Paso 1 de la subida de un archivo: comprueba (con RLS) que el usuario ve el
 * presupuesto y devuelve una URL firmada de subida a Storage válida 2 minutos.
 * El archivo va directo del móvil a Storage, sin pasar por el servidor.
 */
export async function prepareQuoteUpload(input: { quoteId: string; fileName: string; mime: string; size: number }) {
  const parsed = z
    .object({
      quoteId: uuid,
      fileName: z.string().min(1).max(200),
      mime: z.enum(ALLOWED_MIME as [string, ...string[]], "Solo se admiten PDF o fotos (JPG, PNG, WEBP, HEIC)"),
      size: z.number().int().positive().max(MAX_BYTES, "El archivo no puede pasar de 15 MB"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Archivo no válido" };

  const supabase = await createClient();
  const { data: quote } = await supabase
    .from("quotes")
    .select("id, lead_id, company_id")
    .eq("id", parsed.data.quoteId)
    .maybeSingle();
  if (!quote) return { ok: false as const, message: "Presupuesto no encontrado." };

  const safeName = parsed.data.fileName
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(-80) || "archivo";
  const path = `${quote.company_id}/${quote.lead_id}/${quote.id}/${crypto.randomUUID().slice(0, 8)}-${safeName}`;

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from("presupuestos").createSignedUploadUrl(path);
  if (error || !data) return { ok: false as const, message: "No se ha podido preparar la subida. Inténtalo de nuevo." };
  return { ok: true as const, path, token: data.token };
}

const acceptSchema = z.object({
  quoteId: uuid,
  leadId: uuid,
  acceptedOn: isoDate.refine((d) => d <= todayMadrid(), "La fecha no puede ser futura"),
  amount: euros.optional(),
  filePath: z.string().min(10).optional(),
  fileName: z.string().max(200).optional(),
  fileMime: z.string().max(100).optional(),
  fileSize: z.coerce.number().int().nonnegative().optional(),
});

export async function acceptQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const get = (k: string) => {
    const v = formData.get(k);
    return v === null || v === "" ? undefined : v;
  };
  const parsed = acceptSchema.safeParse({
    quoteId: get("quoteId"),
    leadId: get("leadId"),
    acceptedOn: get("acceptedOn"),
    amount: get("amount"),
    filePath: get("filePath"),
    fileName: get("fileName"),
    fileMime: get("fileMime"),
    fileSize: get("fileSize"),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("quote_accept", {
    p_quote_id: d.quoteId,
    p_accepted_on: d.acceptedOn,
    p_amount_net: d.amount ? Number(d.amount) : undefined,
    p_file_path: d.filePath,
    p_file_name: d.fileName,
    p_file_mime: d.fileMime,
    p_file_size: d.fileSize,
  });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(d.leadId);
  return ok("¡Presupuesto aceptado! Queda registrado.");
}

export async function attachQuoteFile(input: {
  quoteId: string; leadId: string; filePath: string; fileName: string; fileMime: string; fileSize: number;
}): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("quote_attach_file", {
    p_quote_id: input.quoteId,
    p_file_path: input.filePath,
    p_file_name: input.fileName,
    p_file_mime: input.fileMime,
    p_file_size: input.fileSize,
  });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(input.leadId);
  return ok("Archivo adjuntado.");
}

export async function rejectQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ quoteId: uuid, leadId: uuid, note: optionalText(1000) })
    .safeParse({ quoteId: formData.get("quoteId"), leadId: formData.get("leadId"), note: formData.get("note") ?? undefined });
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("quote_reject", { p_quote_id: parsed.data.quoteId, p_note: parsed.data.note });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(parsed.data.leadId);
  return ok("Presupuesto marcado como rechazado.");
}

export async function updateQuoteAmount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ quoteId: uuid, leadId: uuid, amount: euros, reason: z.string().trim().min(3, "Indica el motivo").max(500) })
    .safeParse({
      quoteId: formData.get("quoteId"), leadId: formData.get("leadId"),
      amount: formData.get("amount"), reason: formData.get("reason"),
    });
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("quote_update_amount", {
    p_quote_id: parsed.data.quoteId, p_amount_net: Number(parsed.data.amount), p_reason: parsed.data.reason,
  });
  if (error) return fail(dbErrorMessage(error));
  refreshLead(parsed.data.leadId);
  return ok("Importe corregido.");
}
