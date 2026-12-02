import type { Metadata } from "next";
import { requireAgency } from "@/lib/auth/session";
import { listCompanies } from "@/lib/data/agency";
import { Card, PageHeader } from "@/components/ui/card";
import { ManualLeadForm } from "@/components/agency/lead-forms";

export const metadata: Metadata = { title: "Lead manual" };

export default async function NewLeadPage({ searchParams }: PageProps<"/agencia/leads/nuevo">) {
  await requireAgency();
  const { empresa } = await searchParams;
  const companies = (await listCompanies()).filter((c) => c.status !== "baja");
  return (
    <>
      <PageHeader title="Alta manual de lead" />
      <Card><ManualLeadForm companies={companies} defaultCompany={typeof empresa === "string" ? empresa : undefined} /></Card>
    </>
  );
}
