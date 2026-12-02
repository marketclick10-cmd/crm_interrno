import Link from "next/link";
import type { Route } from "next";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/card";
import { formatPhone } from "@/lib/domain/phone";
import { timeAgo } from "@/lib/domain/dates";
import { formAnswers, type LeadListItem } from "@/lib/data/leads";

/** Lista de leads en tarjetas (móvil) que se convierten en filas en pantallas grandes. */
export function LeadList({
  leads,
  hrefBase,
  showCompany = false,
}: {
  leads: LeadListItem[];
  hrefBase: "/panel/leads" | "/agencia/leads";
  showCompany?: boolean;
}) {
  if (leads.length === 0) {
    return <EmptyState title="No hay leads con estos filtros" />;
  }
  return (
    <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
      {leads.map((lead) => {
        const firstAnswer = formAnswers(lead.form_answers)[0]?.respuesta;
        return (
          <li key={lead.id}>
            <Link
              href={`${hrefBase}/${lead.id}` as Route}
              className="flex items-start gap-3 px-4 py-3 hover:bg-stone-50 focus-visible:bg-stone-50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-stone-900">{lead.full_name ?? "Sin nombre"}</p>
                  {lead.is_duplicate ? <Badge className="tone-gray">Duplicado</Badge> : null}
                </div>
                <p className="truncate text-sm text-stone-600">
                  {[formatPhone(lead.phone_e164), lead.municipality].filter(Boolean).join(" · ")}
                </p>
                {firstAnswer ? <p className="mt-0.5 truncate text-sm text-stone-500">{firstAnswer}</p> : null}
                {showCompany ? <p className="mt-0.5 text-xs font-medium text-brand-700">{lead.companies?.trade_name}</p> : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <StatusBadge status={lead.status} />
                <span className="text-xs text-stone-500">{timeAgo(lead.received_at)}</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
