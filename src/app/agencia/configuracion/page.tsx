import type { Metadata } from "next";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, PageHeader } from "@/components/ui/card";
import { AgencySettingsForm, InviteAgencyMemberForm } from "@/components/agency/agency-forms";
import { removeAgencyMember } from "@/lib/actions/agency";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const viewer = await requireAgency();
  const supabase = await createClient();
  const [{ data: settings }, { data: team }] = await Promise.all([
    supabase.from("agency_settings").select("*").single(),
    supabase.from("agency_members").select("user_id, created_at, profiles(full_name, email)").order("created_at"),
  ]);
  if (!settings) throw new Error("Falta la configuración de la agencia");
  return (
    <>
      <PageHeader title="Configuración" />
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card><AgencySettingsForm s={settings} /></Card>
        <Card>
          <CardTitle>Equipo de la agencia</CardTitle>
          <ul className="mb-4 divide-y divide-stone-100">
            {(team ?? []).map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{m.profiles?.full_name || m.profiles?.email}</p>
                  <p className="truncate text-xs text-stone-500">{m.profiles?.email}</p>
                </div>
                {m.user_id !== viewer.id ? (
                  <form action={removeAgencyMember}>
                    <input type="hidden" name="user_id" value={m.user_id} />
                    <button type="submit" className="text-xs text-rose-700 hover:underline">Quitar</button>
                  </form>
                ) : <span className="text-xs text-stone-500">Tú</span>}
              </li>
            ))}
          </ul>
          <InviteAgencyMemberForm />
        </Card>
      </div>
    </>
  );
}
