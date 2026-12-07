import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getLeadDetail, listCampaignNames } from "@/lib/data/leads";
import { LeadDetailView } from "@/components/leads/lead-detail";
import { LeadContactForm } from "@/components/agency/lead-forms";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Lead" };

export default async function AgencyLeadPage({ params }: PageProps<"/agencia/leads/[id]">) {
  await requireAgency();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await getLeadDetail(id);
  if (!detail) notFound();

  const campaigns = await listCampaignNames(detail.lead.company_id);

  // Registro de acceso de la agencia a datos de un cliente (auditoría RGPD).
  const supabase = await createClient();
  await supabase.rpc("audit_access", {
    p_action: "lead.view", p_entity_type: "lead", p_entity_id: id, p_company_id: detail.lead.company_id,
  });

  return (
    <>
      <ButtonLink href="/agencia/leads" variant="ghost" size="sm" className="-ml-3 mb-2">← Leads</ButtonLink>
      <LeadDetailView detail={detail} isAgency basePath="/agencia/leads" companyName={detail.lead.companies?.trade_name ?? ""} campaignSuggestions={campaigns.names} />
      {!detail.lead.anonymized_at ? (
        <Card className="mt-4">
          <CardTitle>Corregir datos de contacto (agencia)</CardTitle>
          <LeadContactForm lead={detail.lead} />
        </Card>
      ) : null}
    </>
  );
}
