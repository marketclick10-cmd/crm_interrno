import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { hasPassword } from "@/lib/auth/password";

/** Quien aún no tiene contraseña (p. ej. al aceptar la invitación) pasa primero por «Mi cuenta». */
function destination(metadata: Record<string, unknown> | undefined, next: string): string {
  return hasPassword(metadata) ? next : "/cuenta?crear=1";
}

/** Enlaces de los emails (acceso e invitación): token_hash → sesión. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const code = searchParams.get("code");
  const supabase = await createClient();

  // Plantillas propias (token_hash): funcionan desde cualquier navegador.
  if (tokenHash && type && ["email", "invite", "magiclink"].includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(destination(data.user?.user_metadata, next), request.url));
  }
  // Plantilla por defecto de Supabase (flujo PKCE con ?code=): debe abrirse en el
  // mismo navegador en el que se pidió el acceso.
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destination(data.user?.user_metadata, next), request.url));
  }
  return NextResponse.redirect(new URL("/login?error=enlace", request.url));
}
