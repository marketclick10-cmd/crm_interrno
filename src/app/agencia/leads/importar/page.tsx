import type { Metadata } from "next";
import { requireAgency } from "@/lib/auth/session";
import { listCompanies } from "@/lib/data/agency";
import { Card, PageHeader } from "@/components/ui/card";
import { CsvImport } from "@/components/agency/lead-forms";

export const metadata: Metadata = { title: "Importar CSV" };

export default async function ImportPage({ searchParams }: PageProps<"/agencia/leads/importar">) {
  await requireAgency();
  const { empresa } = await searchParams;
  const companies = await listCompanies();
  return (
    <>
      <PageHeader title="Importar leads desde CSV" subtitle="Plan B mientras la app de Meta está en revisión, o para recuperar leads antiguos." />
      <Card><CsvImport companies={companies} defaultCompany={typeof empresa === "string" ? empresa : undefined} /></Card>
    </>
  );
}
