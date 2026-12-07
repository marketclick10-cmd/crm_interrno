"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import type { Route } from "next";
import { cn } from "@/components/ui/cn";
import { Input, Select } from "@/components/ui/field";
import { STATUS_LABEL, LEAD_STATUSES } from "@/lib/domain/lead-status";
import { NO_CAMPAIGN } from "@/lib/domain/campaign";

const CHIPS: Array<{ value: string; label: string }> = [
  { value: "", label: "Todos" },
  { value: "abiertos", label: "Pendientes" },
  ...LEAD_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
  { value: "duplicados", label: "Duplicados" },
];

/** Filtros por estado (chips desplazables en móvil), búsqueda y empresa (agencia). */
export function LeadFilters({ companies, campaigns }: {
  companies?: Array<{ id: string; trade_name: string }>;
  campaigns?: { names: string[]; hasUncategorized: boolean };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const current = params.get("estado") ?? "";

  function navigate(changes: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("p");
    startTransition(() => router.replace(`${pathname}?${next.toString()}` as Route));
  }

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigate({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() });
  }

  return (
    <div className={cn("mb-4 space-y-3", pending && "opacity-70")}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <form onSubmit={onSearch} className="flex-1" role="search">
          <Input name="q" type="search" defaultValue={params.get("q") ?? ""} placeholder="Buscar por nombre, teléfono, email o municipio" aria-label="Buscar" />
        </form>
        {companies ? (
          <Select
            aria-label="Empresa"
            defaultValue={params.get("empresa") ?? ""}
            onChange={(e) => navigate({ empresa: e.target.value })}
            className="sm:max-w-64"
          >
            <option value="">Todas las empresas</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.trade_name}</option>
            ))}
          </Select>
        ) : null}
        {campaigns && (campaigns.names.length > 0 || campaigns.hasUncategorized) ? (
          <Select
            aria-label="Campaña"
            defaultValue={params.get("campana") ?? ""}
            onChange={(e) => navigate({ campana: e.target.value })}
            className="sm:max-w-64"
          >
            <option value="">Todas las campañas</option>
            {campaigns.names.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
            {campaigns.hasUncategorized ? <option value={NO_CAMPAIGN}>Sin campaña</option> : null}
          </Select>
        ) : null}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {CHIPS.map((chip) => (
          <button
            key={chip.value}
            type="button"
            onClick={() => navigate({ estado: chip.value })}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1",
              current === chip.value ? "bg-stone-900 text-white ring-stone-900" : "bg-white text-stone-700 ring-stone-300 hover:bg-stone-100",
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}
