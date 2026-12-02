"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAgency } from "@/lib/auth/session";
import { ensureInvitedUser } from "@/lib/users";
import { emailList, inviteSchema, percent } from "@/lib/validation/company";
import { dbErrorMessage, fail, fromZodError, ok, type ActionState } from "./result";

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

const agencySchema = z.object({
  legal_name: z.string().trim().max(200).optional().transform((v) => v || null),
  trade_name: z.string().trim().min(2).max(120),
  tax_id: z.string().trim().max(20).optional().transform((v) => v || null),
  address: z.string().trim().max(300).optional().transform((v) => v || null),
  email: z.string().trim().max(200).optional().transform((v) => v || null),
  phone: z.string().trim().max(40).optional().transform((v) => v || null),
  default_commission_rate: percent,
  default_attribution_window_months: int(1, 60),
  default_status_update_deadline_days: int(1, 60),
  default_escalation_days: int(1, 60),
  default_quote_followup_days: int(1, 120),
  default_known_contact_window_hours: int(1, 720),
  default_retention_months: int(6, 120),
  verification_sample_pct: z.coerce.number().min(1).max(100),
  weekly_digest_emails: emailList,
});

export async function updateAgencySettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const parsed = agencySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("agency_settings").update(parsed.data).eq("id", true);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/agencia/configuracion");
  return ok("Configuración guardada. Los valores por defecto se aplican a las empresas nuevas.");
}

export async function inviteAgencyMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  let userId: string;
  try {
    ({ userId } = await ensureInvitedUser(parsed.data.email, parsed.data.full_name));
  } catch (e) {
    return fail((e as Error).message);
  }
  const supabase = await createClient();
  const { error } = await supabase.from("agency_members").insert({ user_id: userId });
  if (error) return fail(error.code === "23505" ? "Ya forma parte del equipo." : dbErrorMessage(error));
  revalidatePath("/agencia/configuracion");
  return ok(`${parsed.data.email} ya forma parte del equipo de la agencia.`);
}

export async function removeAgencyMember(formData: FormData) {
  await requireAgency();
  const userId = z.uuid().parse(formData.get("user_id"));
  const supabase = await createClient();
  await supabase.from("agency_members").delete().eq("user_id", userId); // RLS: nadie se quita a sí mismo
  revalidatePath("/agencia/configuracion");
}
