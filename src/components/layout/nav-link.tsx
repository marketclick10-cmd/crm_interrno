"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import { cn } from "@/components/ui/cn";

export function NavLink({ href, children, exact = false, variant = "side" }: {
  href: Route; children: React.ReactNode; exact?: boolean; variant?: "side" | "bottom" | "top";
}) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        variant === "bottom" && "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold",
        variant === "bottom" && (active ? "text-brand-700" : "text-stone-500"),
        variant === "side" && "block rounded-xl px-3 py-2 text-sm font-medium",
        variant === "side" && (active ? "bg-brand-50 text-brand-700" : "text-stone-700 hover:bg-stone-100"),
        variant === "top" && "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium",
        variant === "top" && (active ? "bg-brand-50 text-brand-700" : "text-stone-700"),
      )}
    >
      {children}
    </Link>
  );
}
