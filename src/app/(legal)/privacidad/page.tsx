import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Política de privacidad</h1>
      <p className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-900">[PENDIENTE DE REVISIÓN LEGAL]</p>
      <p className="mt-4 text-stone-600">
        Este texto debe redactarlo o revisarlo un profesional. Construye Digital actúa como encargado del
        tratamiento de los datos de los particulares por cuenta de cada empresa cliente (responsable).
      </p>
    </main>
  );
}
