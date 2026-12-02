import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";

/** Portada: cada persona va a su panel. */
export default async function Home() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.isAgency) redirect("/agencia");
  if (viewer.memberships.length > 0) redirect("/panel");
  redirect("/sin-acceso");
}
