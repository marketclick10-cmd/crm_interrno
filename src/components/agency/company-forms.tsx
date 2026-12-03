"use client";
import { useActionState, useEffect, useRef } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { Card, CardTitle } from "@/components/ui/card";
import { createCompany, deleteCompany, inviteCompanyMember, updateCompany, updateCompanySettings } from "@/lib/actions/companies";
import type { ActionState } from "@/lib/actions/result";

export interface CompanyValues {
  id?: string;
  trade_name?: string;
  legal_name?: string | null;
  tax_id?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  notify_emails?: string[];
  notify_whatsapp?: string | null;
  service_area?: string | null;
  status?: "activa" | "pausada" | "baja";
}

export interface SettingsValues {
  commission_rate: number;
  attribution_window_months: number;
  status_update_deadline_days: number;
  escalation_days: number;
  quote_followup_days: number;
  known_contact_window_hours: number;
  retention_months: number;
}

const pctText = (rate: number) => String(Math.round(rate * 10_000) / 100).replace(".", ",");

function CompanyDataFields({ v, state }: { v: CompanyValues; state: ActionState }) {
  const e = state?.fieldErrors ?? {};
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Nombre comercial *" htmlFor="trade_name" errors={e.trade_name}>
        <Input id="trade_name" name="trade_name" required defaultValue={v.trade_name} />
      </Field>
      <Field label="Razón social" htmlFor="legal_name" errors={e.legal_name}>
        <Input id="legal_name" name="legal_name" defaultValue={v.legal_name ?? ""} />
      </Field>
      <Field label="CIF / NIF" htmlFor="tax_id" errors={e.tax_id}>
        <Input id="tax_id" name="tax_id" defaultValue={v.tax_id ?? ""} />
      </Field>
      <Field label="Persona de contacto" htmlFor="contact_name" errors={e.contact_name}>
        <Input id="contact_name" name="contact_name" defaultValue={v.contact_name ?? ""} />
      </Field>
      <Field label="Teléfono de contacto" htmlFor="contact_phone" errors={e.contact_phone}>
        <Input id="contact_phone" name="contact_phone" type="tel" defaultValue={v.contact_phone ?? ""} />
      </Field>
      <Field label="WhatsApp para avisos" htmlFor="notify_whatsapp" errors={e.notify_whatsapp} hint="Se usará cuando activemos los avisos por WhatsApp.">
        <Input id="notify_whatsapp" name="notify_whatsapp" type="tel" defaultValue={v.notify_whatsapp ?? ""} />
      </Field>
      <Field label="Emails de avisos" htmlFor="notify_emails" errors={e.notify_emails} hint="Separados por comas. Aquí llegarán los leads nuevos." className="sm:col-span-2">
        <Input id="notify_emails" name="notify_emails" defaultValue={(v.notify_emails ?? []).join(", ")} />
      </Field>
      <Field label="Zona de trabajo" htmlFor="service_area" errors={e.service_area} className="sm:col-span-2">
        <Textarea id="service_area" name="service_area" rows={2} defaultValue={v.service_area ?? ""} />
      </Field>
    </div>
  );
}

function SettingsFields({ v, state }: { v: SettingsValues; state: ActionState }) {
  const e = state?.fieldErrors ?? {};
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Comisión (%) *" htmlFor="commission_rate" errors={e.commission_rate} hint="Sobre el importe sin IVA de cada presupuesto aceptado.">
        <Input id="commission_rate" name="commission_rate" inputMode="decimal" required defaultValue={pctText(v.commission_rate)} />
      </Field>
      <Field label="Ventana de atribución (meses)" htmlFor="attribution_window_months" errors={e.attribution_window_months}>
        <Input id="attribution_window_months" name="attribution_window_months" type="number" min={1} max={60} required defaultValue={v.attribution_window_months} />
      </Field>
      <Field label="Plazo «Ya era cliente» (horas)" htmlFor="known_contact_window_hours" errors={e.known_contact_window_hours}>
        <Input id="known_contact_window_hours" name="known_contact_window_hours" type="number" min={1} max={720} required defaultValue={v.known_contact_window_hours} />
      </Field>
      <Field label="Recordatorio sin actualizar (días)" htmlFor="status_update_deadline_days" errors={e.status_update_deadline_days}>
        <Input id="status_update_deadline_days" name="status_update_deadline_days" type="number" min={1} max={60} required defaultValue={v.status_update_deadline_days} />
      </Field>
      <Field label="Alerta a la agencia tras (días más)" htmlFor="escalation_days" errors={e.escalation_days}>
        <Input id="escalation_days" name="escalation_days" type="number" min={1} max={60} required defaultValue={v.escalation_days} />
      </Field>
      <Field label="Seguimiento de presupuesto enviado (días)" htmlFor="quote_followup_days" errors={e.quote_followup_days}>
        <Input id="quote_followup_days" name="quote_followup_days" type="number" min={1} max={120} required defaultValue={v.quote_followup_days} />
      </Field>
      <Field label="Conservación de leads sin venta (meses)" htmlFor="retention_months" errors={e.retention_months}>
        <Input id="retention_months" name="retention_months" type="number" min={6} max={120} required defaultValue={v.retention_months} />
      </Field>
    </div>
  );
}

export function CreateCompanyForm({ defaults }: { defaults: SettingsValues }) {
  const [state, action] = useActionState(createCompany, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <Card><CardTitle>Datos de la empresa</CardTitle><CompanyDataFields v={{}} state={state} /></Card>
      <Card><CardTitle>Condiciones</CardTitle><SettingsFields v={defaults} state={state} /></Card>
      <Card>
        <CardTitle>Titular (opcional)</CardTitle>
        <p className="mb-3 text-sm text-stone-600">Le enviaremos una invitación por email para entrar en su panel.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" htmlFor="owner_name" errors={e.owner_name}><Input id="owner_name" name="owner_name" /></Field>
          <Field label="Email" htmlFor="owner_email" errors={e.owner_email}><Input id="owner_email" name="owner_email" type="email" /></Field>
        </div>
      </Card>
      <SubmitButton size="lg" pendingText="Creando…">Dar de alta la empresa</SubmitButton>
    </form>
  );
}

export function EditCompanyForm({ values }: { values: CompanyValues }) {
  const [state, action] = useActionState(updateCompany, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={values.id} />
      <FormMessage state={state} />
      <CompanyDataFields v={values} state={state} />
      <Field label="Estado" htmlFor="status" hint="Una empresa pausada o de baja conserva su historial.">
        <Select id="status" name="status" defaultValue={values.status} className="sm:max-w-xs">
          <option value="activa">Activa</option>
          <option value="pausada">Pausada</option>
          <option value="baja">Baja</option>
        </Select>
      </Field>
      <SubmitButton>Guardar datos</SubmitButton>
    </form>
  );
}

export function CompanySettingsForm({ companyId, values }: { companyId: string; values: SettingsValues }) {
  const [state, action] = useActionState(updateCompanySettings, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="company_id" value={companyId} />
      <FormMessage state={state} />
      <SettingsFields v={values} state={state} />
      <SubmitButton>Guardar condiciones</SubmitButton>
    </form>
  );
}

export function InviteMemberForm({ companyId, allowOwner }: { companyId: string; allowOwner: boolean }) {
  const [state, action] = useActionState(inviteCompanyMember, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  const e = state?.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="company_id" value={companyId} />
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Nombre" htmlFor="invite_name" errors={e.full_name}><Input id="invite_name" name="full_name" required /></Field>
        <Field label="Email" htmlFor="invite_email" errors={e.email}><Input id="invite_email" name="email" type="email" required /></Field>
        <Field label="Rol" htmlFor="invite_role">
          <Select id="invite_role" name="role" defaultValue="company_member">
            {allowOwner ? <option value="company_owner">Titular</option> : null}
            <option value="company_member">Empleado</option>
          </Select>
        </Field>
      </div>
      <SubmitButton variant="secondary" pendingText="Enviando…">Enviar invitación</SubmitButton>
    </form>
  );
}

/** Zona de peligro: borrado definitivo, confirmando con el nombre comercial. */
export function DeleteCompanyForm({ companyId, companyName, blocked }: { companyId: string; companyName: string; blocked: boolean }) {
  const [state, action] = useActionState(deleteCompany, null);
  if (blocked) {
    return (
      <p className="text-sm text-stone-600">
        Esta empresa tiene comisiones o liquidaciones, así que no se puede borrar: el historial del dinero se conserva.
        Si ya no trabajas con ella, cambia su estado a <strong>Baja</strong> en «Datos».
      </p>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="company_id" value={companyId} />
      <p className="text-sm text-stone-700">
        Borra la empresa con <strong>todos sus leads, presupuestos, archivos, usuarios asignados y la conexión con Meta</strong>.
        No se puede deshacer. Úsalo para empresas de prueba o clientes que no llegaron a empezar.
      </p>
      <FormMessage state={state} />
      <Field label={`Para confirmar, escribe «${companyName}»`} htmlFor="confirm_name">
        <Input id="confirm_name" name="confirm_name" autoComplete="off" required />
      </Field>
      <SubmitButton variant="danger" pendingText="Borrando…">Borrar empresa definitivamente</SubmitButton>
    </form>
  );
}
