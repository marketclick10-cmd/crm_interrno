"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { setPassword } from "@/lib/actions/account";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

export function PasswordForm({ passwordSet }: { passwordSet: boolean }) {
  const [state, action] = useActionState(setPassword, null);

  if (state?.ok) {
    return (
      <div className="space-y-4">
        <FormMessage state={state} />
        <Link href="/" className="block w-full rounded-xl bg-brand-600 px-4 py-3 text-center font-semibold text-white">
          Ir al panel
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field
        label={passwordSet ? "Nueva contraseña" : "Contraseña"}
        htmlFor="password"
        hint={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres.`}
        errors={state?.fieldErrors?.password}
      >
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required autoFocus />
      </Field>
      <Field label="Repite la contraseña" htmlFor="confirm" errors={state?.fieldErrors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton className="w-full" size="lg">Guardar contraseña</SubmitButton>
    </form>
  );
}
