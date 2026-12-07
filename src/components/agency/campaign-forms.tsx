"use client";
import { useActionState, useState } from "react";
import { Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { setLeadCampaign } from "@/lib/actions/leads-admin";
import { setFormCampaign } from "@/lib/actions/meta";
import type { ActionState } from "@/lib/actions/result";

/** Ficha del lead (solo agencia): ver y cambiar su campaña. */
export function LeadCampaignEditor({ leadId, campaign, manual, suggestions }: {
  leadId: string;
  campaign: string | null;
  manual: boolean;
  suggestions: string[];
}) {
  const [state, action] = useActionState(setLeadCampaign, null);
  // Se abre guardando el estado de ese momento; al guardar bien (estado nuevo y correcto) se cierra solo.
  const [opened, setOpened] = useState<{ at: ActionState } | null>(null);
  const isOpen = opened !== null && !(state?.ok && state !== opened.at);
  const listId = `campanas-${leadId}`;
  if (!isOpen) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className={campaign ? "" : "italic text-stone-500"}>{campaign ?? "Sin campaña"}</span>
        {manual ? <span className="text-xs text-stone-500">(puesta a mano)</span> : null}
        <button type="button" onClick={() => setOpened({ at: state })} className="text-xs font-semibold text-brand-700 hover:underline">
          Cambiar
        </button>
        {state?.ok ? <span className="w-full text-xs text-emerald-700">{state.message}</span> : null}
      </span>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <Input name="campaign" defaultValue={campaign ?? ""} maxLength={120} list={listId} aria-label="Campaña" autoFocus />
      <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
      <p className="text-xs text-stone-500">Déjalo vacío para volver a la campaña automática (la del formulario de Meta).</p>
      <div className="flex gap-2">
        <SubmitButton size="sm">Guardar</SubmitButton>
        <button type="button" onClick={() => setOpened(null)} className="text-sm text-stone-600 hover:underline">Cancelar</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** Pantalla «Conexión con Meta»: campaña asignada a un formulario. */
export function FormCampaignEditor({ formId, label, formName }: { formId: string; label: string | null; formName: string | null }) {
  const [state, action] = useActionState(setFormCampaign, null);
  return (
    <form action={action} className="mt-1 flex flex-wrap items-center gap-2">
      <input type="hidden" name="form_id" value={formId} />
      <label className="text-xs text-stone-500" htmlFor={`fc-${formId}`}>Campaña</label>
      <Input
        id={`fc-${formId}`}
        name="campaign"
        defaultValue={label ?? ""}
        placeholder={formName ?? "Nombre de la campaña"}
        maxLength={120}
        className="h-8 max-w-64 py-1 text-sm"
      />
      <SubmitButton size="sm" variant="secondary">Guardar</SubmitButton>
      {state ? <span className={`w-full text-xs ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>{state.message}</span> : null}
    </form>
  );
}
