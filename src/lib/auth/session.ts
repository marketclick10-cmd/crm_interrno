import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type MemberRole = Database["public"]["Enums"]["member_role"];

export interface Membership {
  companyId: string;
  companyName: string;
  role: MemberRole;
}

export interface Viewer {
  id: string;
  email: string;
  fullName: string;
  isAgency: boolean;
  memberships: Membership[];
}

export const ACTIVE_COMPANY_COOKIE = "empresa_activa";

/**
 * Usuario actual (una sola lectura por petición gracias a `cache`).
 * Devuelve null si no hay sesión válida.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const [profile, agency, members] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle(),
    supabase.from("agency_members").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase
      .from("company_members")
      .select("company_id, role, companies(trade_name)")
      .eq("user_id", userId),
  ]);

  return {
    id: userId,
    email: profile.data?.email ?? String(data.claims.email ?? ""),
    fullName: profile.data?.full_name ?? "",
    isAgency: Boolean(agency.data),
    memberships: (members.data ?? [])
      .map((m) => ({
        companyId: m.company_id,
        companyName: m.companies?.trade_name ?? "",
        role: m.role,
      }))
      .sort((a, b) => a.companyName.localeCompare(b.companyName, "es")),
  };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

/** Solo el equipo de Construye Digital. */
export async function requireAgency(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!viewer.isAgency) redirect("/panel");
  return viewer;
}

/** Usuario de empresa cliente, con la empresa activa (si pertenece a varias). */
export async function requireCompany(): Promise<{ viewer: Viewer; company: Membership }> {
  const viewer = await requireViewer();
  if (viewer.memberships.length === 0) {
    redirect(viewer.isAgency ? "/agencia" : "/sin-acceso");
  }
  const chosen = (await cookies()).get(ACTIVE_COMPANY_COOKIE)?.value;
  const company = viewer.memberships.find((m) => m.companyId === chosen) ?? viewer.memberships[0];
  return { viewer, company };
}
