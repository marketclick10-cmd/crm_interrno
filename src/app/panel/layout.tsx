import Link from "next/link";
import { requireCompany } from "@/lib/auth/session";
import { signOut } from "@/app/(auth)/login/actions";
import { switchCompany } from "@/lib/actions/company-switch";
import { NavLink } from "@/components/layout/nav-link";

/** Panel del reformista: pensado primero para el móvil, con barra inferior. */
export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const { viewer, company } = await requireCompany();
  return (
    <div className="min-h-dvh pb-20 sm:pb-0">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/panel" className="min-w-0">
            <p className="truncate text-base font-bold">{company.companyName}</p>
            <p className="text-xs text-stone-500">Construye Digital</p>
          </Link>
          <nav className="hidden gap-1 sm:flex">
            <NavLink href="/panel" exact variant="top">Inicio</NavLink>
            <NavLink href="/panel/leads" variant="top">Leads</NavLink>
          </nav>
          <div className="flex items-center gap-2">
            {viewer.memberships.length > 1 ? (
              <form action={switchCompany}>
                <select name="companyId" defaultValue={company.companyId} aria-label="Cambiar de empresa"
                  className="h-9 max-w-40 rounded-lg bg-stone-100 px-2 text-sm">
                  {viewer.memberships.map((m) => <option key={m.companyId} value={m.companyId}>{m.companyName}</option>)}
                </select>
                <button type="submit" className="ml-1 text-sm underline">Cambiar</button>
              </form>
            ) : null}
            {viewer.isAgency ? <Link href="/agencia" className="text-sm font-medium text-brand-700">Agencia</Link> : null}
            <Link href="/cuenta" className="text-sm text-stone-600 hover:underline">Mi cuenta</Link>
            <form action={signOut}><button type="submit" className="text-sm text-stone-600 hover:underline">Salir</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5">{children}</main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-10 flex border-t border-stone-200 bg-white sm:hidden" aria-label="Principal">
        <NavLink href="/panel" exact variant="bottom"><span aria-hidden className="text-lg">⌂</span>Inicio</NavLink>
        <NavLink href="/panel/leads" variant="bottom"><span aria-hidden className="text-lg">☰</span>Leads</NavLink>
      </nav>
    </div>
  );
}
