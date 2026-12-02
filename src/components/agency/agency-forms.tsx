"use client";
import { useActionState, useEffect, useRef } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { CardTitle } from "@/components/ui/card";
import { inviteAgencyMember, updateAgencySettings } from "@/lib/actions/agency";
import type { Database } from "@/lib/database.types";

type Settings = Database["public"]["Tables"]["agency_settings"]["Row"];

export function AgencySettingsForm({ s }: { s: Settings }) {
  const [state, action] = useActionState(updateAgencySettings, null);
  const e = state?.fieldErrors ?? {};
  const num = (name: keyof Settings, label: string, min: number, max: number) => (
    <Field label={label} htmlFor={name} errors={e[name]}>
      <Input id={name} name={name} type="number" min={min} max={max} required defaultValue={String(s[name])} />
    </Field>
  );
  return (
    <form action={action} className="space-y-6">
      <FormMessage state={state} />
      <div>
        <CardTitle>Datos de la agencia (aparecen en las liquidaciones)</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre comercial" htmlFor="trade_name" errors={e.trade_name}><Input id="trade_name" name="trade_name" required defaultValue={s.trade_name} /></Field>
          <Field label="Razón social" htmlFor="legal_name"><Input id="legal_name" name="legal_name" defaultValue={s.legal_name ?? ""} /></Field>
          <Field label="CIF / NIF" htmlFor="tax_id"><Input id="tax_id" name="tax_id" defaultValue={s.tax_id ?? ""} /></Field>
          <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" defaultValue={s.email ?? ""} /></Field>
          <Field label="Teléfono" htmlFor="phone"><Input id="phone" name="phone" defaultValue={s.phone ?? ""} /></Field>
          <Field label="Dirección" htmlFor="address"><Input id="address" name="address" defaultValue={s.address ?? ""} /></Field>
        </div>
        <p className="mt-2 text-xs text-stone-500">La subida del logo para los PDF llega con las liquidaciones (Fase 3).</p>
      </div>
      <div>
        <CardTitle>Valores por defecto para empresas nuevas</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Comisión (%)" htmlFor="default_commission_rate" errors={e.default_commission_rate}>
            <Input id="default_commission_rate" name="default_commission_rate" inputMode="decimal" required
              defaultValue={String(Math.round(s.default_commission_rate * 10_000) / 100).replace(".", ",")} />
          </Field>
          {num("default_attribution_window_months", "Ventana de atribución (meses)", 1, 60)}
          {num("default_known_contact_window_hours", "Plazo «Ya era cliente» (horas)", 1, 720)}
          {num("default_status_update_deadline_days", "Recordatorio sin actualizar (días)", 1, 60)}
          {num("default_escalation_days", "Alerta a la agencia tras (días más)", 1, 60)}
          {num("default_quote_followup_days", "Seguimiento de presupuesto (días)", 1, 120)}
          {num("default_retention_months", "Conservación de leads sin venta (meses)", 6, 120)}
          {num("verification_sample_pct", "Muestra de verificación (%)", 1, 100)}
        </div>
      </div>
      <Field label="Emails del resumen semanal" htmlFor="weekly_digest_emails" hint="Separados por comas (Fase 4)." errors={e.weekly_digest_emails}>
        <Input id="weekly_digest_emails" name="weekly_digest_emails" defaultValue={s.weekly_digest_emails.join(", ")} />
      </Field>
      <SubmitButton>Guardar configuración</SubmitButton>
    </form>
  );
}

export function InviteAgencyMemberForm() {
  const [state, action] = useActionState(inviteAgencyMember, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  const e = state?.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="ag_name" errors={e.full_name}><Input id="ag_name" name="full_name" required /></Field>
        <Field label="Email" htmlFor="ag_email" errors={e.email}><Input id="ag_email" name="email" type="email" required /></Field>
      </div>
      <SubmitButton variant="secondary" pendingText="Enviando…">Añadir al equipo</SubmitButton>
    </form>
  );
}
