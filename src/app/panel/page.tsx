import type { Metadata } from "next";
import { requireCompany } from "@/lib/auth/session";
import { listLeads } from "@/lib/data/leads";
import { monthCounters } from "@/lib/data/stats";
import { LeadList } from "@/components/leads/lead-list";
import { PageHeader, Stat } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { formatEuros } from "@/lib/domain";
import { formatMonth } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Inicio" };

export default async function PanelHome() {
  const { viewer, company } = await requireCompany();
  const [nuevos, abiertos, stats] = await Promise.all([
    listLeads({ companyId: company.companyId, status: "nuevo" }),
    listLeads({ companyId: company.companyId, status: "abiertos" }),
    monthCounters(company.companyId),
  ]);
  const firstName = viewer.fullName.split(" ")[0];

  return (
    <>
      <PageHeader title={firstName ? `Hola, ${firstName}` : "Hola"} subtitle={`Resumen de ${formatMonth(new Date())}`} />

      <section className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            Sin contactar{" "}
            {nuevos.total > 0 ? <span className="ml-1 rounded-full bg-brand-600 px-2 py-0.5 text-sm text-white">{nuevos.total}</span> : null}
          </h2>
        </div>
        {nuevos.total > 0 ? (
          <>
            <p className="mb-2 text-sm text-stone-600">Llama cuanto antes: los primeros minutos son los que más cuentan.</p>
            <LeadList leads={nuevos.leads.slice(0, 10)} hrefBase="/panel/leads" />
          </>
        ) : (
          <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">¡Todo al día! No tienes leads nuevos sin contactar.</p>
        )}
      </section>

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Recibidos" value={stats.received} hint="este mes" />
        <Stat label="Contactados" value={stats.contacted} hint={`${stats.contactedIn24h} en menos de 24 h`} />
        <Stat label="Presupuestos" value={stats.quotesSent} hint="enviados este mes" />
        <Stat label="Aceptados" value={stats.accepted} hint={formatEuros(stats.acceptedAmountCents, { fromCents: true })} />
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">En curso ({abiertos.total})</h2>
          <ButtonLink href="/panel/leads" variant="ghost" size="sm">Ver todos</ButtonLink>
        </div>
        <LeadList leads={abiertos.leads.filter((l) => l.status !== "nuevo").slice(0, 10)} hrefBase="/panel/leads" />
      </section>
    </>
  );
}
