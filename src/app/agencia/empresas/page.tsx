import type { Metadata } from "next";
import Link from "next/link";
import { requireAgency } from "@/lib/auth/session";
import { listCompanies } from "@/lib/data/agency";
import { PageHeader, EmptyState } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatRate } from "@/lib/domain";
import { formatDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Empresas" };

const STATUS_TONE = { activa: "tone-green", pausada: "tone-amber", baja: "tone-gray" } as const;

export default async function CompaniesPage({ searchParams }: PageProps<"/agencia/empresas">) {
  await requireAgency();
  const companies = await listCompanies();
  const { borrada } = await searchParams;
  return (
    <>
      <PageHeader title="Empresas" subtitle={`${companies.length} empresas cliente`} actions={<ButtonLink href="/agencia/empresas/nueva">+ Nueva empresa</ButtonLink>} />
      {borrada ? <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Empresa borrada.</p> : null}
      {companies.length === 0 ? (
        <EmptyState title="Aún no hay empresas" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((c) => (
            <li key={c.id}>
              <Link href={`/agencia/empresas/${c.id}`} className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 hover:ring-brand-500">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{c.trade_name}</p>
                  <Badge className={STATUS_TONE[c.status]}>{c.status}</Badge>
                </div>
                <p className="mt-1 text-sm text-stone-600">{c.service_area ?? "Sin zona indicada"}</p>
                <p className="mt-2 text-xs text-stone-500">
                  Comisión {c.company_settings ? formatRate(c.company_settings.commission_rate) : "—"} · alta {formatDate(c.joined_on)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
