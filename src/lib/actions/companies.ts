"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireAgency, requireViewer } from "@/lib/auth/session";
import { ensureInvitedUser } from "@/lib/users";
import { createAdminClient } from "@/lib/supabase/admin";
import { companyDataSchema, companySettingsSchema, inviteSchema } from "@/lib/validation/company";
import { dbErrorMessage, fail, fromZodError, ok, type ActionState } from "./result";

const formObject = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string"));

/** Alta de empresa: datos + condiciones + (opcional) invitación al titular. */
export async function createCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const raw = formObject(formData);
  const data = companyDataSchema.safeParse(raw);
  const settings = companySettingsSchema.safeParse(raw);
  const owner = raw.owner_email
    ? inviteSchema.safeParse({ email: raw.owner_email, full_name: raw.owner_name })
    : null;
  if (!data.success) return fromZodError(data.error);
  if (!settings.success) return fromZodError(settings.error);
  if (owner && !owner.success) {
    const r = fromZodError(owner.error);
    return { ...r!, fieldErrors: { owner_email: r?.fieldErrors?.email, owner_name: r?.fieldErrors?.full_name } };
  }

  const supabase = await createClient();
  const { data: company, error } = await supabase.from("companies").insert(data.data).select("id").single();
  if (error) return fail(dbErrorMessage(error));

  const { error: sErr } = await supabase.from("company_settings").update(settings.data).eq("company_id", company.id);
  if (sErr) return fail(`Empresa creada, pero no se guardaron las condiciones: ${dbErrorMessage(sErr)}`);

  if (owner?.success) {
    try {
      const { userId } = await ensureInvitedUser(owner.data.email, owner.data.full_name);
      const { error: mErr } = await supabase
        .from("company_members")
        .insert({ company_id: company.id, user_id: userId, role: "company_owner" });
      if (mErr) return fail(`Empresa creada, pero no se pudo asignar al titular: ${dbErrorMessage(mErr)}`);
    } catch (e) {
      return fail(`Empresa creada, pero ${(e as Error).message.toLowerCase()}`);
    }
  }
  revalidatePath("/agencia", "layout");
  redirect(`/agencia/empresas/${company.id}?creada=1`);
}

export async function updateCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const raw = formObject(formData);
  const id = z.uuid().safeParse(raw.id);
  const data = companyDataSchema
    .extend({ status: z.enum(["activa", "pausada", "baja"]) })
    .safeParse(raw);
  if (!id.success) return fail("Empresa no válida.");
  if (!data.success) return fromZodError(data.error);
  const supabase = await createClient();
  const { error } = await supabase.from("companies").update(data.data).eq("id", id.data);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/agencia", "layout");
  return ok("Datos guardados.");
}

export async function updateCompanySettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const raw = formObject(formData);
  const id = z.uuid().safeParse(raw.company_id);
  const settings = companySettingsSchema.safeParse(raw);
  if (!id.success) return fail("Empresa no válida.");
  if (!settings.success) return fromZodError(settings.error);
  const supabase = await createClient();
  const { error } = await supabase.from("company_settings").update(settings.data).eq("company_id", id.data);
  if (error) return fail(dbErrorMessage(error));
  revalidatePath(`/agencia/empresas/${id.data}`);
  return ok("Condiciones guardadas. Los cambios se aplican a partir de ahora; lo ya registrado no cambia.");
}

/** Invitar a un usuario a una empresa. La agencia puede invitar titulares y empleados; el titular, solo empleados. */
export async function inviteCompanyMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await requireViewer();
  const raw = formObject(formData);
  const parsed = inviteSchema
    .extend({ company_id: z.uuid(), role: z.enum(["company_owner", "company_member"]) })
    .safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const isOwner = viewer.memberships.some((m) => m.companyId === d.company_id && m.role === "company_owner");
  if (!viewer.isAgency && !(isOwner && d.role === "company_member")) return fail("No tienes permiso para invitar usuarios aquí.");

  let result: { userId: string; invited: boolean };
  try {
    result = await ensureInvitedUser(d.email, d.full_name);
  } catch (e) {
    return fail((e as Error).message);
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_members")
    .insert({ company_id: d.company_id, user_id: result.userId, role: d.role, invited_by: viewer.id });
  if (error) {
    return fail(error.code === "23505" ? "Esa persona ya tiene acceso a esta empresa." : dbErrorMessage(error));
  }
  revalidatePath(`/agencia/empresas/${d.company_id}`);
  return ok(result.invited ? `Invitación enviada a ${d.email}.` : `${d.email} ya tenía usuario: ahora también tiene acceso a esta empresa.`);
}

export async function removeCompanyMember(formData: FormData) {
  await requireViewer();
  const companyId = z.uuid().parse(formData.get("company_id"));
  const userId = z.uuid().parse(formData.get("user_id"));
  const supabase = await createClient();
  // RLS: la agencia puede quitar a cualquiera; el titular, solo a empleados.
  await supabase.from("company_members").delete().eq("company_id", companyId).eq("user_id", userId);
  revalidatePath(`/agencia/empresas/${companyId}`);
}

/**
 * Borrado definitivo de una empresa (solo agencia). La base de datos lo impide si
 * tiene comisiones o liquidaciones; exige escribir el nombre comercial exacto.
 */
export async function deleteCompany(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAgency();
  const id = z.uuid().safeParse(formData.get("company_id"));
  const confirmName = String(formData.get("confirm_name") ?? "");
  if (!id.success) return fail("Empresa no válida.");
  if (!confirmName.trim()) return fail("Escribe el nombre de la empresa para confirmar.");

  const supabase = await createClient();
  const { data: files, error } = await supabase.rpc("agency_delete_company", {
    p_company_id: id.data,
    p_confirm_name: confirmName,
  });
  if (error) return fail(dbErrorMessage(error));

  // Archivos de presupuestos de la empresa borrada (Storage privado).
  const paths = (files ?? []).filter(Boolean);
  if (paths.length) {
    const admin = createAdminClient();
    for (let i = 0; i < paths.length; i += 100) {
      const { error: sErr } = await admin.storage.from("presupuestos").remove(paths.slice(i, i + 100));
      if (sErr) console.error("[delete-company] storage", sErr.message);
    }
  }
  revalidatePath("/agencia", "layout");
  redirect("/agencia/empresas?borrada=1");
}
