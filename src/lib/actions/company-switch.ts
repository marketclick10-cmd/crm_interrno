"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACTIVE_COMPANY_COOKIE, requireViewer } from "@/lib/auth/session";

/** Cambia la empresa activa (solo para usuarios que pertenecen a varias). */
export async function switchCompany(formData: FormData) {
  const viewer = await requireViewer();
  const companyId = String(formData.get("companyId") ?? "");
  if (viewer.memberships.some((m) => m.companyId === companyId)) {
    (await cookies()).set(ACTIVE_COMPANY_COOKIE, companyId, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect("/panel");
}
