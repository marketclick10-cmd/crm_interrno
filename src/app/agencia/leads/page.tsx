import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAgency } from "@/lib/auth/session";
import { listLeads, parseLeadFilters } from "@/lib/data/leads";
import { listCompanies } from "@/lib/data/agency";
import { LeadList } from "@/components/leads/lead-list";
import { LeadFilters } from "@/components/leads/lead-filters";
import { Pagination } from "@/components/leads/pagination";
import { PageHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Leads" };

export default async function AgencyLeads({ searchParams }: PageProps<"/agencia/leads">) {
  await requireAgency();
  const params = await searchParams;
  const [{ leads, total, page, pageSize }, companies] = await Promise.all([listLeads(parseLeadFilters(params)), listCompanies()]);
  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Todas las empresas"
        actions={<>
          <ButtonLink href="/agencia/leads/importar" variant="secondary">Importar CSV</ButtonLink>
          <ButtonLink href="/agencia/leads/nuevo">+ Lead manual</ButtonLink>
        </>}
      />
      <Suspense><LeadFilters companies={companies} /></Suspense>
      <LeadList leads={leads} hrefBase="/agencia/leads" showCompany />
      <Pagination basePath="/agencia/leads" params={params} page={page} pageSize={pageSize} total={total} />
    </>
  );
}
