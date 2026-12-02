"use client";
import { useActionState, useState } from "react";
import { cn } from "@/components/ui/cn";
import { Field, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { changeLeadStatus } from "@/lib/actions/leads";
import {
  DISCARD_REASON_LABEL, REJECTION_REASON_LABEL, STATUS_LABEL, STATUS_TONE,
  allowedTargets, needsReason, type LeadStatus, type DiscardReason,
} from "@/lib/domain/lead-status";

/**
 * Cambio de estado en 1-2 toques: se pulsa el nuevo estado y, si exige motivo,
 * aparece el selector. Las reglas definitivas las aplica la base de datos.
 */
export function StatusChanger({
  leadId, status, hasQuote, isAgency, knownClientAllowed, knownClientHoursLeft, knownClientWindowHours,
}: {
  leadId: string;
  status: LeadStatus;
  hasQuote: boolean;
  isAgency: boolean;
  knownClientAllowed: boolean;
  knownClientHoursLeft: number;
  knownClientWindowHours: number;
}) {
  const [target, setTarget] = useState<LeadStatus | null>(null);
  const [state, action] = useActionState(async (prev: Parameters<typeof changeLeadStatus>[0], fd: FormData) => {
    const result = await changeLeadStatus(prev, fd);
    if (result?.ok) setTarget(null);
    return result;
  }, null);
  const targets = allowedTargets(status, { isAgency, hasQuote });

  if (targets.length === 0) {
    return (
      <p className="text-sm text-stone-600">
        {status === "aceptado"
          ? "Lead aceptado. Si necesitas cambiar algo, escríbenos y lo corregimos."
          : "No hay cambios de estado disponibles."}
      </p>
    );
  }

  const reason = target ? needsReason(target) : null;
  const directTargets = targets.filter((t) => t !== status);

  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {directTargets.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTarget(target === t ? null : t)}
            className={cn(
              "min-h-11 rounded-xl px-3 py-2 text-sm font-semibold ring-1 ring-inset transition",
              target === t ? `${STATUS_TONE[t]} ring-2` : "bg-white text-stone-800 ring-stone-300 hover:bg-stone-50",
            )}
            aria-pressed={target === t}
          >
            {STATUS_LABEL[t]}
          </button>
        ))}
      </div>
      {!hasQuote ? (
        <p className="text-xs text-stone-500">Para «Presupuesto enviado» o «Aceptado», añade el presupuesto más abajo.</p>
      ) : null}

      {target ? (
        <form action={action} className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <input type="hidden" name="leadId" value={leadId} />
          <input type="hidden" name="to" value={target} />
          {reason === "discard" ? (
            <Field label="Motivo del descarte" htmlFor="discardReason" errors={state?.fieldErrors?.discardReason}
              hint={knownClientAllowed && !isAgency
                ? `«Ya era cliente» solo se puede marcar durante las primeras ${knownClientWindowHours} h (quedan ${knownClientHoursLeft} h).`
                : undefined}>
              <Select id="discardReason" name="discardReason" required defaultValue="">
                <option value="" disabled>Elige un motivo</option>
                {(Object.keys(DISCARD_REASON_LABEL) as DiscardReason[]).map((r) => (
                  <option key={r} value={r} disabled={r === "ya_era_cliente" && !knownClientAllowed}>
                    {DISCARD_REASON_LABEL[r]}{r === "ya_era_cliente" && !knownClientAllowed ? " (plazo vencido: avisa a la agencia)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {reason === "rejection" ? (
            <Field label="Motivo del rechazo" htmlFor="rejectionReason" errors={state?.fieldErrors?.rejectionReason}>
              <Select id="rejectionReason" name="rejectionReason" required defaultValue="">
                <option value="" disabled>Elige un motivo</option>
                {Object.entries(REJECTION_REASON_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label={reason ? "Nota (obligatoria si el motivo es «Otro»)" : "Nota (opcional)"} htmlFor="status-note">
            <Textarea id="status-note" name="note" rows={2} placeholder="Ej.: le llamo el lunes, visita el jueves a las 10…" />
          </Field>
          <div className="flex gap-2">
            <SubmitButton className="flex-1">Guardar: {STATUS_LABEL[target]}</SubmitButton>
            <Button variant="ghost" onClick={() => setTarget(null)}>Cancelar</Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
