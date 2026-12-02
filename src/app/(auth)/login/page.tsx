import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceso" };

const ERRORS: Record<string, string> = {
  enlace: "El enlace no es válido o ha caducado. Pide un código nuevo.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/");
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-xl font-black text-white">CD</div>
          <h1 className="text-2xl font-bold">Construye Digital</h1>
          <p className="mt-1 text-sm text-stone-600">Panel de clientes potenciales</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
          <LoginForm next={next} initialError={error} />
        </div>
      </div>
    </main>
  );
}
