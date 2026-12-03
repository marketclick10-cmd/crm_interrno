"use server";
import { requireViewer } from "@/lib/auth/session";
import { newPasswordSchema } from "@/lib/auth/password";
import { createClient } from "@/lib/supabase/server";
import { fail, fromZodError, ok, type ActionState } from "./result";

/** Crear o cambiar la contraseña del usuario que tiene la sesión abierta. */
export async function setPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireViewer();
  const parsed = newPasswordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: { password_set: true },
  });
  if (error) {
    if (error.code === "same_password") return fail("Esa ya es tu contraseña actual. Elige otra.");
    if (error.code === "weak_password") return fail("La contraseña es demasiado débil. Usa una más larga o con más variedad.");
    if (error.code === "reauthentication_needed") {
      return fail("Por seguridad, sal y vuelve a entrar con un código por email antes de cambiar la contraseña.");
    }
    console.error("[password]", error.code, error.message);
    return fail("No se ha podido guardar la contraseña. Inténtalo de nuevo.");
  }
  return ok("Contraseña guardada. A partir de ahora puedes entrar con tu email y tu contraseña.");
}
