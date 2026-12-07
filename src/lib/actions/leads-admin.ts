"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAgency } from "@/lib/auth/session";
import { normalizePhone } from "@/lib/domain/phone";
import { normalizeEmail } from "@/lib/domain/names";
import { normalizeCampaign } from "@/lib/domain/campaign";
import type { Json } from "@/lib/database.types";
import { dbErrorMessage, fail, fromZodError, ok, type ActionState } from "./result";

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

/** Alta manual de un lead por la agencia (p. ej. un lead que llegó por teléfono desde un anuncio). */
export async function createManualLead(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const parsed = z
    .object({
      company_id: z.uuid("Elige la empresa"),
      full_name: z.string().trim().min(2, "Escribe el nombre").max(120),
      phone: z.string().trim().min(6, "Escribe el teléfono"),
      email: text(200),
      municipality: text(120),
      postal_code: text(10),
      need: text(2000),
      campaign_name: text(120),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!phone) return fail("Revisa el teléfono.", { phone: ["Teléfono no válido"] });
  const email = d.email ? normalizeEmail(d.email) : null;
  if (d.email && !email) return fail("Revisa el email.", { email: ["Email no válido"] });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ingest_lead", {
    p_lead: {
      company_id: d.company_id,
      source: "manual",
      campaign_name: d.campaign_name,
      full_name: d.full_name,
      phone_e164: phone,
      phone_raw: d.phone,
      email,
      municipality: d.municipality,
      postal_code: d.postal_code,
      form_answers: d.need ? [{ pregunta: "¿Qué necesita?", respuesta: d.need }] : [],
    },
  });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/agencia", "layout");
  redirect(`/agencia/leads/${data[0].lead_id}`);
}

const csvRowSchema = z.object({
  external_id: z.string().regex(/^\d{5,25}$/, "ID de Meta no válido").nullable(),
  external_created_at: z.iso.datetime({ offset: true }).nullable(),
  campaign_id: text(40).nullable(), campaign_name: text(300).nullable(),
  adset_id: text(40).nullable(), adset_name: text(300).nullable(),
  ad_id: text(40).nullable(), ad_name: text(300).nullable(),
  external_form_id: text(40).nullable(), form_name: text(300).nullable(),
  platform: text(20).nullable(), is_organic: z.boolean().nullable(),
  full_name: text(200).nullable(), phone_raw: text(60).nullable(), email: text(200).nullable(),
  municipality: text(120).nullable(), postal_code: text(12).nullable(),
  form_answers: z.array(z.object({ pregunta: z.string().max(500), respuesta: z.string().max(2000) })).max(50),
});

export interface ImportSummary {
  created: number;
  existing: number;
  duplicates: number;
  failed: Array<{ row: number; reason: string }>;
}

/**
 * Importa filas ya leídas del CSV (la vista previa se hace en el navegador y aquí
 * se vuelve a validar todo). Es idempotente: un lead con el mismo ID de Meta no se
 * duplica aunque se importe dos veces o ya haya entrado por el webhook.
 */
export async function importCsvLeads(companyId: string, rowsJson: string): Promise<{ ok: boolean; message: string; summary?: ImportSummary }> {
  await requireAgency();
  if (!z.uuid().safeParse(companyId).success) return { ok: false, message: "Elige la empresa." };
  let rows: unknown;
  try {
    rows = JSON.parse(rowsJson);
  } catch {
    return { ok: false, message: "Datos no válidos." };
  }
  const parsed = z.array(csvRowSchema).max(5000, "Máximo 5.000 filas por importación").safeParse(rows);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos no válidos." };

  const supabase = await createClient();
  const summary: ImportSummary = { created: 0, existing: 0, duplicates: 0, failed: [] };
  for (const [i, row] of parsed.data.entries()) {
    const phone = normalizePhone(row.phone_raw);
    const email = normalizeEmail(row.email);
    if (!phone && !email) {
      summary.failed.push({ row: i + 2, reason: "Sin teléfono ni email válidos" });
      continue;
    }
    const payload: Record<string, Json> = {
      company_id: companyId,
      source: "csv_import",
      provider: row.external_id ? "meta" : null,
      external_id: row.external_id,
      external_created_at: row.external_created_at,
      campaign_id: row.campaign_id, campaign_name: row.campaign_name,
      adset_id: row.adset_id, adset_name: row.adset_name,
      ad_id: row.ad_id, ad_name: row.ad_name,
      external_form_id: row.external_form_id, form_name: row.form_name,
      platform: row.platform, is_organic: row.is_organic,
      full_name: row.full_name, phone_e164: phone, phone_raw: row.phone_raw, email,
      municipality: row.municipality, postal_code: row.postal_code,
      form_answers: row.form_answers,
      raw_payload: { origen: "csv_import", fila: i + 2 },
    };
    const { data, error } = await supabase.rpc("ingest_lead", { p_lead: payload });
    if (error) {
      summary.failed.push({ row: i + 2, reason: dbErrorMessage(error) });
    } else if (!data[0].was_created) summary.existing++;
    else if (data[0].is_duplicate) summary.duplicates++;
    else summary.created++;
  }
  revalidatePath("/agencia", "layout");
  return {
    ok: true,
    message: `Importación terminada: ${summary.created} nuevos, ${summary.duplicates} duplicados, ${summary.existing} ya existían${summary.failed.length ? `, ${summary.failed.length} con errores` : ""}.`,
    summary,
  };
}

/** Corrección de datos de contacto por la agencia (queda en la auditoría). */
export async function updateLeadContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const parsed = z
    .object({
      id: z.uuid(),
      full_name: z.string().trim().min(1).max(200),
      phone: z.string().trim().optional(),
      email: text(200),
      municipality: text(120),
      postal_code: text(12),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.phone && !phone) return fail("Teléfono no válido.", { phone: ["Teléfono no válido"] });
  const email = d.email ? normalizeEmail(d.email) : null;
  if (d.email && !email) return fail("Email no válido.", { email: ["Email no válido"] });
  const supabase = await createClient();
  const { error } = await supabase
    .from("leads")
    .update({ full_name: d.full_name, phone_e164: phone, email, municipality: d.municipality, postal_code: d.postal_code })
    .eq("id", d.id);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/agencia/leads/${d.id}`);
  return ok("Datos corregidos.");
}

/** La agencia cambia la campaña de un lead. Vacío = volver a la campaña automática. */
export async function setLeadCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const id = z.uuid().safeParse(formData.get("lead_id"));
  if (!id.success) return fail("Lead no válido.");
  const campaign = normalizeCampaign(formData.get("campaign"));
  if (campaign && typeof campaign === "object") return fail(campaign.error, { campaign: [campaign.error] });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lead_set_campaign", { p_lead_id: id.data, p_campaign: campaign ?? "" });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/agencia", "layout");
  return ok(campaign ? `Campaña guardada: ${data}` : `Campaña automática: ${data ?? "Sin campaña"}`);
}
