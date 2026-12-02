import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCompany } from "@/lib/auth/session";
import { listLeads, parseLeadFilters } from "@/lib/data/leads";
import { LeadList } from "@/components/leads/lead-list";
import { LeadFilters } from "@/components/leads/lead-filters";
import { Pagination } from "@/components/leads/pagination";
import { PageHeader } from "@/components/ui/card";

export const metadata: Metadata = { title: "Leads" };

export default async function PanelLeads({ searchParams }: PageProps<"/panel/leads">) {
  const { company } = await requireCompany();
  const params = await searchParams;
  const filters = { ...parseLeadFilters(params), companyId: company.companyId };
  const { leads, total, page, pageSize } = await listLeads(filters);
  return (
    <>
      <PageHeader title="Leads" />
      <Suspense><LeadFilters /></Suspense>
      <LeadList leads={leads} hrefBase="/panel/leads" />
      <Pagination basePath="/panel/leads" params={params} page={page} pageSize={pageSize} total={total} />
    </>
  );
}
