import Link from "next/link";
import { requireAgency } from "@/lib/auth/session";
import { signOut } from "@/app/(auth)/login/actions";
import { NavLink } from "@/components/layout/nav-link";

const NAV = [
  { href: "/agencia", label: "Resumen", exact: true },
  { href: "/agencia/leads", label: "Leads" },
  { href: "/agencia/empresas", label: "Empresas" },
  { href: "/agencia/configuracion", label: "Configuración" },
] as const;

/** Panel de agencia: menú lateral en escritorio y barra superior desplazable en móvil. */
export default async function AgencyLayout({ children }: LayoutProps<"/agencia">) {
  const viewer = await requireAgency();
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-60 shrink-0 border-r border-stone-200 bg-white lg:flex lg:flex-col">
        <Link href="/agencia" className="flex items-center gap-2 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-sm font-black text-white">CD</span>
          <span className="font-bold leading-tight">Construye Digital<br /><span className="text-xs font-normal text-stone-500">Agencia</span></span>
        </Link>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((n) => <NavLink key={n.href} href={n.href} exact={"exact" in n}>{n.label}</NavLink>)}
        </nav>
        <div className="border-t border-stone-200 px-5 py-4 text-sm">
          <p className="truncate font-medium">{viewer.fullName || viewer.email}</p>
          <div className="flex gap-3">
            <Link href="/cuenta" className="text-stone-600 hover:underline">Mi cuenta</Link>
            <form action={signOut}><button type="submit" className="text-stone-600 hover:underline">Salir</button></form>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 pt-3">
            <span className="font-bold">Construye Digital · Agencia</span>
            <div className="flex gap-3">
              <Link href="/cuenta" className="text-sm text-stone-600">Mi cuenta</Link>
              <form action={signOut}><button type="submit" className="text-sm text-stone-600">Salir</button></form>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 py-2">
            {NAV.map((n) => <NavLink key={n.href} href={n.href} exact={"exact" in n} variant="top">{n.label}</NavLink>)}
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
