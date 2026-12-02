import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";

/**
 * Devuelve el id del usuario con ese email; si no existe, lo crea y le envía
 * la invitación por email (Supabase Auth). Llamar SOLO tras comprobar permisos.
 */
export async function ensureInvitedUser(email: string, fullName: string): Promise<{ userId: string; invited: boolean }> {
  const admin = createAdminClient();
  const normalized = email.trim().toLowerCase();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", normalized).maybeSingle();
  if (existing) return { userId: existing.id, invited: false };

  const { data, error } = await admin.auth.admin.inviteUserByEmail(normalized, {
    data: { full_name: fullName },
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
  });
  if (error || !data.user) {
    console.error("[invite]", error?.message);
    throw new Error("No se ha podido enviar la invitación. Revisa el email e inténtalo de nuevo.");
  }
  if (fullName) await admin.from("profiles").update({ full_name: fullName }).eq("id", data.user.id);
  return { userId: data.user.id, invited: true };
}
