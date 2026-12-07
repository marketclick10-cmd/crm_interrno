import type { Metadata } from "next";
import Link from "next/link";
import { requireAgency } from "@/lib/auth/session";
import { companyOverview, integrationAlerts } from "@/lib/data/agency";
import type { Route } from "next";
import { monthCounters } from "@/lib/data/stats";
import { campaignSummary } from "@/lib/data/leads";
import { NO_CAMPAIGN, campaignLabel } from "@/lib/domain/campaign";
import { Card, PageHeader, Stat, EmptyState } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { formatEuros } from "@/lib/domain";
import { formatDateTime, formatMonth, startOfMonthMadridISO } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Resumen" };

const eur = (cents: number) => formatEuros(cents, { fromCents: true });
const pct = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)} %` : "—");

export default async function AgencyDashboard() {
  await requireAgency();
  const [rows, totals, alerts, campaignsAll, campaignsMonth] = await Promise.all([
    companyOverview(), monthCounters(), integrationAlerts(),
    campaignSummary(), campaignSummary({ since: new Date(startOfMonthMadridISO()) }),
  ]);
  const companyName = new Map(rows.map((r) => [r.id, r.name]));
  const monthKey = (c: string | null, company: string) => `${company}|${c ?? ""}`;
  const monthCount = new Map(campaignsMonth.map((r) => [monthKey(r.campaign, r.companyId), r.total]));
  const pending = rows.reduce((t, r) => t + r.commissionPendingCents, 0);
  const stale = rows.reduce((t, r) => t + r.stale, 0);

  return (
    <>
      <PageHeader
        title="Resumen"
        subtitle={`Datos de ${formatMonth(new Date())}. Las gráficas y alertas completas llegan en la Fase 4.`}
        actions={<ButtonLink href="/agencia/empresas/nueva">+ Nueva empresa</ButtonLink>}
      />
      {alerts.connections.length || alerts.autoForms.length || alerts.failedMetaJobs || alerts.stuckMetaJobs ? (
        <Card className="mb-6 border-l-4 border-rose-500">
          <h2 className="mb-2 font-semibold">Requiere atención</h2>
          <ul className="space-y-1 text-sm">
            {alerts.connections.map((c) => (
              <li key={c.id}>
                <Link className="font-medium underline" href={`/agencia/empresas/${c.company_id}/meta` as Route}>{c.companies?.trade_name}</Link>:{" "}
                {c.status === "pendiente" ? "conexión con Meta sin probar" : c.status === "token_caducado" ? "el token de Meta ha caducado o le faltan permisos" : `error en la conexión con Meta${c.last_error ? ` (${c.last_error})` : ""}`}
              </li>
            ))}
            {alerts.autoForms.map((f) => (
              <li key={f.id}>
                <Link className="font-medium underline" href={`/agencia/empresas/${f.company_id}/meta` as Route}>{f.companies?.trade_name}</Link>: ha llegado un lead de un formulario nuevo ({f.external_form_id}). Revísalo y ponle nombre.
              </li>
            ))}
            {alerts.failedMetaJobs ? <li>{alerts.failedMetaJobs} leads de Meta no se han podido leer en los últimos 30 días (la sincronización horaria los reintenta).</li> : null}
            {alerts.stuckMetaJobs ? <li>{alerts.stuckMetaJobs} leads de Meta llevan más de 15 minutos esperando en la cola. Revisa la tarea programada.</li> : null}
          </ul>
        </Card>
      ) : null}
      {alerts.newForms.length ? (
        <Card className="mb-6 border-l-4 border-sky-500">
          <h2 className="mb-2 font-semibold">Formularios nuevos conectados</h2>
          <ul className="space-y-1 text-sm">
            {alerts.newForms.map((f) => (
              <li key={f.id}>
                <Link className="font-medium underline" href={`/agencia/empresas/${f.company_id}/meta` as Route}>{f.companies?.trade_name}</Link>:
                {" "}«{f.name}». Sus leads entran con la campaña «{f.campaign_label || f.name}». Puedes cambiar el nombre de la campaña en la pantalla de Meta.
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Leads del mes" value={totals.received} />
        <Stat label="Contactados < 24 h" value={pct(totals.contactedIn24h, totals.received)} hint={`${totals.contactedIn24h} de ${totals.received}`} />
        <Stat label="Aceptados del mes" value={totals.accepted} hint={eur(totals.acceptedAmountCents)} />
        <Stat label="Comisión del mes" value={eur(totals.commissionCents)} />
        <Stat label="Comisión sin liquidar" value={eur(pending)} hint={stale ? `${stale} leads estancados` : "Sin leads estancados"} />
      </div>

      <Card className="overflow-x-auto p-0 sm:p-0">
        {rows.length === 0 ? (
          <div className="p-4"><EmptyState title="Aún no hay empresas">Da de alta la primera desde «Nueva empresa».</EmptyState></div>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-3 py-3 text-right">Leads mes</th>
                <th className="px-3 py-3 text-right">Sin contactar</th>
                <th className="px-3 py-3 text-right">Estancados</th>
                <th className="px-3 py-3 text-right">&lt; 24 h</th>
                <th className="px-3 py-3 text-right">Aceptado mes</th>
                <th className="px-3 py-3 text-right">Comisión mes</th>
                <th className="px-4 py-3 text-right">Sin liquidar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link href={`/agencia/empresas/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>
                    {r.status !== "activa" ? <span className="ml-2 text-xs text-stone-500">({r.status})</span> : null}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Link className="hover:underline" href={`/agencia/leads?empresa=${r.id}`}>{r.leadsMonth}</Link>
                  </td>
                  <td className={`px-3 py-3 text-right ${r.uncontacted ? "font-semibold text-brand-700" : ""}`}>{r.uncontacted}</td>
                  <td className={`px-3 py-3 text-right ${r.stale ? "font-semibold text-rose-700" : ""}`}>{r.stale}</td>
                  <td className="px-3 py-3 text-right">{pct(r.contactedIn24h, r.leadsMonth)}</td>
                  <td className="px-3 py-3 text-right">{eur(r.acceptedAmountMonthCents)}</td>
                  <td className="px-3 py-3 text-right">{eur(r.commissionMonthCents)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{eur(r.commissionPendingCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Leads por campaña</h2>
      <Card className="overflow-x-auto p-0 sm:p-0">
        {campaignsAll.length === 0 ? (
          <div className="p-4"><EmptyState title="Aún no hay leads" /></div>
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Campaña</th>
                <th className="px-3 py-3">Empresa</th>
                <th className="px-3 py-3 text-right">Leads mes</th>
                <th className="px-3 py-3 text-right">Leads total</th>
                <th className="px-3 py-3 text-right">Pendientes</th>
                <th className="px-3 py-3 text-right">Aceptados</th>
                <th className="px-4 py-3 text-right">Último lead</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {campaignsAll.map((c) => (
                <tr key={monthKey(c.campaign, c.companyId)} className="hover:bg-stone-50">
                  <td className="px-4 py-3">
                    <Link
                      className={`font-semibold hover:underline ${c.campaign ? "" : "italic text-stone-500"}`}
                      href={`/agencia/leads?empresa=${c.companyId}&campana=${encodeURIComponent(c.campaign ?? NO_CAMPAIGN)}` as Route}
                    >
                      {campaignLabel(c.campaign)}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-stone-600">{companyName.get(c.companyId) ?? "—"}</td>
                  <td className="px-3 py-3 text-right">{monthCount.get(monthKey(c.campaign, c.companyId)) ?? 0}</td>
                  <td className="px-3 py-3 text-right">{c.total}</td>
                  <td className={`px-3 py-3 text-right ${c.open ? "font-semibold text-brand-700" : ""}`}>{c.open}</td>
                  <td className="px-3 py-3 text-right">{c.accepted}</td>
                  <td className="px-4 py-3 text-right text-stone-600">{c.lastLeadAt ? formatDateTime(c.lastLeadAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-2 text-xs text-stone-500">Los duplicados no cuentan. Pulsa una campaña para ver sus leads.</p>
    </>
  );
}
