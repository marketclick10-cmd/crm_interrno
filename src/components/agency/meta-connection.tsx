"use client";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { saveMetaConnection, subscribeMetaPage, syncMetaNow, testMetaConnection } from "@/lib/actions/meta";
import type { ConnectionCheck } from "@/lib/meta/service";

export function MetaConnectionForm({ companyId, current }: {
  companyId: string;
  current: { id: string; page_id: string; page_name: string | null; has_token: boolean; has_leads: boolean } | null;
}) {
  const [state, action] = useActionState(saveMetaConnection, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="company_id" value={companyId} />
      {current ? <input type="hidden" name="connection_id" value={current.id} /> : null}
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ID de la página de Facebook *" htmlFor="page_id" errors={e.page_id}
          hint={current?.has_leads
            ? "No se puede cambiar: esta conexión ya tiene leads."
            : "En Business Suite → Configuración → Páginas → «Identificador» (no el número del perfil de Facebook)."}>
          <Input id="page_id" name="page_id" inputMode="numeric" required defaultValue={current?.page_id} readOnly={Boolean(current?.has_leads)} />
        </Field>
        <Field label="Nombre de la página" htmlFor="page_name" hint="Se rellena solo al probar la conexión.">
          <Input id="page_name" name="page_name" defaultValue={current?.page_name ?? ""} />
        </Field>
      </div>
      <Field
        label={current?.has_token ? "Nuevo token (déjalo vacío para mantener el actual)" : "Token de acceso *"}
        htmlFor="token" errors={e.token}
        hint="Token del usuario del sistema de Construye Digital (recomendado) o token de página de larga duración. Se guarda cifrado y no se vuelve a mostrar."
      >
        <Input id="token" name="token" type="password" autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Formularios (opcional)" htmlFor="forms" errors={e.forms}
        hint="Un ID por línea, opcionalmente seguido del nombre. Si lo dejas vacío, «Probar conexión» los carga solos de la página.">
        <Textarea id="forms" name="forms" rows={3} placeholder={"1234567890123 Presupuesto reforma baño"} className="font-mono" />
      </Field>
      <SubmitButton>{current ? "Guardar cambios" : "Guardar conexión"}</SubmitButton>
    </form>
  );
}

export function MetaConnectionActions({ connectionId }: { connectionId: string }) {
  const [pending, start] = useTransition();
  const [checks, setChecks] = useState<ConnectionCheck[] | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);

  const run = (fn: () => Promise<void>) => start(async () => { setMessage(null); await fn(); });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => run(async () => setChecks((await testMetaConnection(connectionId)).checks))}>
          {pending ? "Comprobando…" : "Probar conexión"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => run(async () => setMessage(await subscribeMetaPage(connectionId)))}>
          Suscribir página al webhook
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => run(async () => setMessage(await syncMetaNow(connectionId)))}>
          Sincronizar ahora (últimos 30 días)
        </Button>
      </div>
      {message ? <FormMessage state={message} /> : null}
      {checks ? (
        <ul className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          {checks.map((c) => (
            <li key={c.label} className="flex gap-2 text-sm">
              <span aria-hidden className={c.ok ? "text-emerald-600" : "text-rose-600"}>{c.ok ? "✔" : "✖"}</span>
              <span><strong>{c.label}:</strong> {c.detail}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
