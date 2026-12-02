"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { fail, ok, type ActionState } from "@/lib/actions/result";

const emailSchema = z.email("Escribe un email válido").transform((e) => e.trim().toLowerCase());

/** Solo se permiten rutas internas como destino tras el login. */
function safeNext(next: FormDataEntryValue | null): string {
  const n = typeof next === "string" ? next : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

export async function requestCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return fail("Escribe un email válido.");
  const supabase = await createClient();
  const next = safeNext(formData.get("next"));
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      shouldCreateUser: false, // solo usuarios invitados
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error && error.status === 429) {
    return fail("Has pedido demasiados códigos. Espera un minuto y vuelve a intentarlo.");
  }
  // Por seguridad no se revela si el email existe o no.
  return ok("Si tu email tiene acceso, te hemos enviado un código de 6 dígitos y un enlace.", { email: parsed.data });
}

export async function verifyCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const token = String(formData.get("token") ?? "").replace(/\D/g, "");
  if (!email.success || token.length < 6) return fail("Escribe el código de 6 dígitos.", undefined);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token, type: "email" });
  if (error) {
    return { ok: false, message: "El código no es correcto o ha caducado. Pide uno nuevo.", data: { email: email.data } };
  }
  redirect(safeNext(formData.get("next")) as "/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
