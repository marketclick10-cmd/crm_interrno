import Link from "next/link";
import type { Route } from "next";
import { Card, CardTitle } from "@/components/ui/card";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { ButtonAnchor } from "@/components/ui/button";
import { formatPhone, telHref, whatsappHref } from "@/lib/domain/phone";
import { formatDate, formatDateTime, todayMadrid, toMadridDate } from "@/lib/domain/dates";
import {
  DISCARD_REASON_LABEL, REJECTION_REASON_LABEL, SOURCE_LABEL,
  canMarkKnownClient, knownClientHoursLeft,
} from "@/lib/domain/lead-status";
import { formAnswers, type LeadDetail } from "@/lib/data/leads";
import { StatusChanger } from "./status-changer";
import { NoteForm } from "./note-form";
import { QuotesSection, type QuoteView } from "./quotes-section";
import { History } from "./history";
import { LeadCampaignEditor } from "@/components/agency/campaign-forms";
import { campaignLabel } from "@/lib/domain/campaign";

/** Ficha del lead: la comparten el panel del reformista y el de la agencia. */
export function LeadDetailView({
  detail, isAgency, basePath, companyName, campaignSuggestions = [],
}: {
  detail: LeadDetail;
  campaignSuggestions?: string[];
  isAgency: boolean;
  basePath: "/panel/leads" | "/agencia/leads";
  companyName: string;
}) {
  const { lead, quotes, commissions, events, original, duplicates } = detail;
  const settings = lead.companies?.company_settings;
  const windowHours = settings?.known_contact_window_hours ?? 48;
  const answers = formAnswers(lead.form_answers);
  const editable = !lead.anonymized_at && !lead.is_duplicate;
  const firstName = lead.full_name?.split(" ")[0] ?? "";
  const waText = `Hola ${firstName}, soy de ${companyName}. Te escribo por la solicitud de presupuesto que nos dejaste.`;

  const quoteViews: QuoteView[] = quotes.map((q) => {
    const c = commissions.find((x) => x.quote_id === q.id);
    return {
      id: q.id,
      label: q.label,
      amount_net: Number(q.amount_net),
      sent_on: q.sent_on,
      status: q.status,
      accepted_on: q.accepted_on,
      rejected_on: q.rejected_on,
      file_name: q.file_name,
      has_file: Boolean(q.file_path),
      file_purged: Boolean(q.file_purged_at),
      commission: c
        ? { rate: Number(c.rate), amount: Number(c.commission_amount), voided: Boolean(c.voided_at), settled: Boolean(c.settlement_id) }
        : null,
      outside_window: q.status === "aceptado" && !c,
    };
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold">{lead.full_name ?? "Sin nombre"}</h1>
              <p className="text-sm text-stone-600">
                {[lead.municipality, lead.postal_code].filter(Boolean).join(" · ") || "Sin municipio"}
              </p>
              {isAgency ? <p className="mt-1 text-sm font-medium text-brand-700">{companyName}</p> : null}
            </div>
            <div className="flex flex-col items-end gap-1">
              <StatusBadge status={lead.status} />
              {lead.discard_reason ? <span className="text-xs text-stone-600">{DISCARD_REASON_LABEL[lead.discard_reason]}</span> : null}
              {lead.rejection_reason ? <span className="text-xs text-stone-600">{REJECTION_REASON_LABEL[lead.rejection_reason]}</span> : null}
            </div>
          </div>

          {lead.anonymized_at ? (
            <p className="mt-3 rounded-xl bg-stone-100 p-3 text-sm">Los datos personales de este lead se suprimieron el {formatDate(lead.anonymized_at)}.</p>
          ) : null}
          {lead.is_duplicate && original ? (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Esta persona ya había escrito el {formatDate(original.received_at)}.{" "}
              <Link className="font-semibold underline" href={`${basePath}/${original.id}` as Route}>Gestiona el lead original</Link>.
            </p>
          ) : null}
          {duplicates.length > 0 ? (
            <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
              Ha vuelto a rellenar el formulario {duplicates.length} {duplicates.length === 1 ? "vez" : "veces"} (último: {formatDate(duplicates[duplicates.length - 1].received_at)}).
            </p>
          ) : null}

          {lead.phone_e164 ? (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <ButtonAnchor href={telHref(lead.phone_e164)} size="lg">Llamar</ButtonAnchor>
              <ButtonAnchor href={whatsappHref(lead.phone_e164, waText)} target="_blank" rel="noopener" size="lg" variant="success">WhatsApp</ButtonAnchor>
            </div>
          ) : null}
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-500">Teléfono</dt><dd className="font-medium">{formatPhone(lead.phone_e164) || "—"}</dd>
            <dt className="text-stone-500">Email</dt>
            <dd className="truncate font-medium">{lead.email ? <a className="underline" href={`mailto:${lead.email}`}>{lead.email}</a> : "—"}</dd>
            <dt className="text-stone-500">Llegó</dt><dd>{formatDateTime(lead.received_at)}</dd>
          </dl>
        </Card>

        {answers.length > 0 ? (
          <Card>
            <CardTitle>Respuestas del formulario</CardTitle>
            <dl className="space-y-3">
              {answers.map((a, i) => (
                <div key={i}>
                  <dt className="text-sm text-stone-500">{a.pregunta}</dt>
                  <dd className="font-medium text-stone-900">{a.respuesta}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ) : null}

        <Card>
          <CardTitle>Estado</CardTitle>
          {editable ? (
            <StatusChanger
              leadId={lead.id}
              status={lead.status}
              hasQuote={quotes.length > 0}
              isAgency={isAgency}
              knownClientAllowed={canMarkKnownClient(lead.received_at, windowHours, isAgency)}
              knownClientHoursLeft={knownClientHoursLeft(lead.received_at, windowHours)}
              knownClientWindowHours={windowHours}
            />
          ) : (
            <p className="text-sm text-stone-600">Este lead no se puede modificar.</p>
          )}
        </Card>

        <Card>
          <CardTitle>Presupuestos</CardTitle>
          <QuotesSection leadId={lead.id} quotes={quoteViews} canEdit={editable} isAgency={isAgency} today={todayMadrid()} />
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardTitle>Notas e historial</CardTitle>
          {editable ? <div className="mb-4"><NoteForm leadId={lead.id} /></div> : null}
          <History events={events} />
        </Card>

        <Card>
          <CardTitle>Origen</CardTitle>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-500">Fuente</dt><dd>{SOURCE_LABEL[lead.source]}</dd>
            <dt className="text-stone-500">Campaña</dt>
            <dd>
              {isAgency ? (
                <LeadCampaignEditor leadId={lead.id} campaign={lead.campaign} manual={lead.campaign_manual} suggestions={campaignSuggestions} />
              ) : (
                <span className={lead.campaign ? "" : "italic text-stone-500"}>{campaignLabel(lead.campaign)}</span>
              )}
            </dd>
            {lead.campaign_name && lead.campaign_name !== lead.campaign ? (<><dt className="text-stone-500">Campaña en Meta</dt><dd>{lead.campaign_name}</dd></>) : null}
            {lead.ad_name ? (<><dt className="text-stone-500">Anuncio</dt><dd>{lead.ad_name}</dd></>) : null}
            {lead.form_name ? (<><dt className="text-stone-500">Formulario</dt><dd>{lead.form_name}</dd></>) : null}
            {lead.platform ? (<><dt className="text-stone-500">Plataforma</dt><dd>{lead.platform === "ig" ? "Instagram" : "Facebook"}</dd></>) : null}
            {lead.external_created_at ? (<><dt className="text-stone-500">Fecha en Meta</dt><dd>{formatDateTime(lead.external_created_at)}</dd></>) : null}
            {lead.external_id ? (<><dt className="text-stone-500">ID de Meta</dt><dd className="break-all font-mono text-xs">{lead.external_id}</dd></>) : null}
            <dt className="text-stone-500">Atribución hasta</dt><dd>{formatDate(toMadridDate(lead.attribution_ends_at))}</dd>
          </dl>
          {lead.is_duplicate ? <Badge className="tone-gray mt-3">Duplicado: no cuenta en estadísticas</Badge> : null}
        </Card>
      </div>
    </div>
  );
}
