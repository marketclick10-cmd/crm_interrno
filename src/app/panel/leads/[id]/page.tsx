import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCompany } from "@/lib/auth/session";
import { getLeadDetail } from "@/lib/data/leads";
import { LeadDetailView } from "@/components/leads/lead-detail";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Lead" };

export default async function PanelLeadPage({ params }: PageProps<"/panel/leads/[id]">) {
  const { id } = await params;
  const { company } = await requireCompany();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await getLeadDetail(id);
  // RLS ya impide ver leads de otras empresas; además se exige la empresa activa.
  if (!detail || detail.lead.company_id !== company.companyId) notFound();
  return (
    <>
      <ButtonLink href="/panel/leads" variant="ghost" size="sm" className="-ml-3 mb-2">← Leads</ButtonLink>
      <LeadDetailView detail={detail} isAgency={false} basePath="/panel/leads" companyName={company.companyName} />
    </>
  );
}
