import Link from "next/link";
import type { Route } from "next";
import { buttonClass } from "@/components/ui/button";

export function Pagination({
  basePath, params, page, pageSize, total,
}: {
  basePath: string;
  params: Record<string, string | string[] | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="mt-3 text-sm text-stone-500">{total} {total === 1 ? "lead" : "leads"}</p>;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === "string" && k !== "p") sp.set(k, v);
    sp.set("p", String(p));
    return `${basePath}?${sp.toString()}` as Route;
  };
  return (
    <div className="mt-4 flex items-center justify-between gap-2 text-sm">
      <span className="text-stone-600">{total} leads · página {page} de {pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className={buttonClass("secondary", "sm")} href={href(page - 1)}>Anterior</Link> : null}
        {page < pages ? <Link className={buttonClass("secondary", "sm")} href={href(page + 1)}>Siguiente</Link> : null}
      </div>
    </div>
  );
}
