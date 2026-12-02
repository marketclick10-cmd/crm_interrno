"use client";
import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { requestCode, verifyCode } from "./actions";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [requestState, requestAction] = useActionState(requestCode, null);
  const [verifyState, verifyAction] = useActionState(verifyCode, null);
  const [changeEmail, setChangeEmail] = useState(false);
  const email = (verifyState?.data?.email ?? requestState?.data?.email) as string | undefined;
  const codeStep = Boolean(email) && !changeEmail;

  if (!codeStep) {
    return (
      <form action={(fd) => { setChangeEmail(false); requestAction(fd); }} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        {initialError ? <FormMessage state={{ ok: false, message: initialError }} /> : null}
        <FormMessage state={requestState?.ok ? null : requestState} />
        <Field label="Tu email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus placeholder="nombre@empresa.es" />
        </Field>
        <SubmitButton className="w-full" size="lg" pendingText="Enviando…">Recibir código</SubmitButton>
        <p className="text-center text-xs text-stone-500">No hace falta contraseña: te mandamos un código por email.</p>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="email" value={email} />
      <FormMessage state={verifyState ?? requestState} />
      <Field label={`Código enviado a ${email}`} htmlFor="token" hint="Si el email solo trae un enlace, ábrelo en este mismo navegador.">
        <Input
          id="token" name="token" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*"
          maxLength={7} required autoFocus placeholder="123456" className="text-center text-2xl tracking-[0.4em]"
        />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Comprobando…">Entrar</SubmitButton>
      <button type="button" onClick={() => setChangeEmail(true)} className="w-full text-center text-sm text-stone-600 underline">
        Usar otro email o pedir un código nuevo
      </button>
    </form>
  );
}
