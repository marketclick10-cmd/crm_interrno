import type { Metadata } from "next";
import Link from "next/link";
import { requireViewer } from "@/lib/auth/session";
import { hasPassword } from "@/lib/auth/password";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Mi cuenta" };

/** Crear o cambiar la contraseña. Tras el primer acceso con código se llega aquí con ?crear=1. */
export default async function AccountPage({ searchParams }: PageProps<"/cuenta">) {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const passwordSet = hasPassword(data.user?.user_metadata);
  const params = await searchParams;
  const firstTime = params.crear === "1" && !passwordSet;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-xl font-black text-white">CD</div>
          <h1 className="text-2xl font-bold">{passwordSet ? "Cambiar contraseña" : "Crea tu contraseña"}</h1>
          <p className="mt-1 text-sm text-stone-600">{viewer.email}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          {firstTime ? (
            <p className="mb-4 text-sm text-stone-700">
              Crea una contraseña para entrar la próxima vez sin esperar el código por email.
            </p>
          ) : null}
          <PasswordForm passwordSet={passwordSet} />
        </div>
        <p className="mt-4 text-center text-sm">
          <Link href="/" className="text-stone-600 underline">
            {passwordSet ? "Volver al panel" : "Ahora no, ir al panel"}
          </Link>
        </p>
      </div>
    </main>
  );
}
