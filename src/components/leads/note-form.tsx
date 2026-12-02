"use client";
import { useActionState, useEffect, useRef } from "react";
import { Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { addLeadNote } from "@/lib/actions/leads";

export function NoteForm({ leadId }: { leadId: string }) {
  const [state, action] = useActionState(addLeadNote, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <label htmlFor="note" className="sr-only">Nueva nota</label>
      <Textarea id="note" name="note" rows={2} required placeholder="Añade una nota (solo la ves tú y la agencia)" />
      <div className="flex items-center justify-between gap-2">
        <FormMessage state={state?.ok ? null : state} />
        <SubmitButton size="sm" variant="secondary" className="ml-auto">Guardar nota</SubmitButton>
      </div>
    </form>
  );
}
