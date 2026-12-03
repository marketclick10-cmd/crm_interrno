"use client";
import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PasswordInput } from "@/components/ui/password-input";
import { FormMessage } from "@/components/ui/form-message";
import { requestCode, signInWithPassword, verifyCode } from "./actions";

type Mode = "password" | "code";

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const [mode, setMode] = useState<Mode>("password");
  return (
    <div className="space-y-4">
      {initialError ? <FormMessage state={{ ok: false, message: initialError }} /> : null}
      {mode === "password" ? <PasswordForm next={next} /> : <CodeForm next={next} />}
      <button
        type="button"
        onClick={() => setMode(mode === "password" ? "code" : "password")}
        className="w-full text-center text-sm text-stone-600 underline"
      >
        {mode === "password"
          ? "¿Primera vez o has olvidado la contraseña? Entra con un código por email"
          : "Entrar con contraseña"}
      </button>
    </div>
  );
}

function PasswordForm({ next }: { next: string }) {
  const [state, action] = useActionState(signInWithPassword, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <Field label="Tu email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus placeholder="nombre@empresa.es" />
      </Field>
      <Field label="Contraseña" htmlFor="password">
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Entrando…">Entrar</SubmitButton>
    </form>
  );
}

function CodeForm({ next }: { next: string }) {
  const [requestState, requestAction] = useActionState(requestCode, null);
  const [verifyState, verifyAction] = useActionState(verifyCode, null);
  const [changeEmail, setChangeEmail] = useState(false);
  const email = (verifyState?.data?.email ?? requestState?.data?.email) as string | undefined;
  const codeStep = Boolean(email) && !changeEmail;

  if (!codeStep) {
    return (
      <form action={(fd) => { setChangeEmail(false); requestAction(fd); }} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <FormMessage state={requestState?.ok ? null : requestState} />
        <Field label="Tu email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus placeholder="nombre@empresa.es" />
        </Field>
        <SubmitButton className="w-full" size="lg" pendingText="Enviando…">Recibir código</SubmitButton>
        <p className="text-center text-xs text-stone-500">Te mandamos un código por email. Después podrás crear tu contraseña.</p>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="email" value={email} />
      <FormMessage state={verifyState ?? requestState} />
      <Field label={`Código enviado a ${email}`} htmlFor="token" hint="También puedes pulsar el botón del email.">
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
