import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, PageHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CompanySettingsForm, DeleteCompanyForm, EditCompanyForm, InviteMemberForm } from "@/components/agency/company-forms";
import { removeCompanyMember } from "@/lib/actions/companies";
import { formatDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Empresa" };

export default async function CompanyPage({ params, searchParams }: PageProps<"/agencia/empresas/[id]">) {
  await requireAgency();
  const { id } = await params;
  const { creada } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: company }, { data: members }, { data: connections }, { count: commissions }, { count: settlements }] = await Promise.all([
    supabase.from("companies").select("*, company_settings(*)").eq("id", id).maybeSingle(),
    supabase.from("company_members").select("user_id, role, created_at, profiles!company_members_user_id_fkey(full_name, email)").eq("company_id", id).order("created_at"),
    supabase.from("lead_connections").select("id, provider, external_account_name, status, last_lead_at").eq("company_id", id),
    supabase.from("commissions").select("id", { count: "exact", head: true }).eq("company_id", id),
    supabase.from("settlements").select("id", { count: "exact", head: true }).eq("company_id", id),
  ]);
  if (!company || !company.company_settings) notFound();

  return (
    <>
      <PageHeader
        title={company.trade_name}
        subtitle={company.legal_name ?? undefined}
        actions={<>
          <ButtonLink href={`/agencia/leads?empresa=${id}`} variant="secondary">Ver leads</ButtonLink>
          <ButtonLink href={`/agencia/leads/nuevo?empresa=${id}`} variant="secondary">+ Lead manual</ButtonLink>
        </>}
      />
      {creada ? <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Empresa dada de alta. Si indicaste titular, ya tiene la invitación en su email.</p> : null}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardTitle>Datos</CardTitle><EditCompanyForm values={company} /></Card>
        <div className="space-y-4">
          <Card>
            <CardTitle>Condiciones</CardTitle>
            <CompanySettingsForm companyId={id} values={company.company_settings} />
          </Card>
          <Card>
            <CardTitle>Usuarios</CardTitle>
            <ul className="mb-4 divide-y divide-stone-100">
              {(members ?? []).map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{m.profiles?.full_name || m.profiles?.email}</p>
                    <p className="truncate text-xs text-stone-500">{m.profiles?.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={m.role === "company_owner" ? "tone-violet" : "tone-gray"}>{m.role === "company_owner" ? "Titular" : "Empleado"}</Badge>
                    <form action={removeCompanyMember}>
                      <input type="hidden" name="company_id" value={id} />
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button type="submit" className="text-xs text-rose-700 hover:underline">Quitar</button>
                    </form>
                  </div>
                </li>
              ))}
              {(members ?? []).length === 0 ? <li className="py-2 text-sm text-stone-600">Sin usuarios todavía.</li> : null}
            </ul>
            <InviteMemberForm companyId={id} allowOwner />
          </Card>
          <Card>
            <CardTitle action={<ButtonLink href={`/agencia/empresas/${id}/meta` as Route} variant="secondary" size="sm">{(connections ?? []).some((c) => c.provider === "meta") ? "Gestionar Meta" : "Conectar Meta"}</ButtonLink>}>
              Conexiones
            </CardTitle>
            {(connections ?? []).length > 0 ? (
              <ul className="space-y-1 text-sm">
                {connections!.map((c) => (
                  <li key={c.id}>
                    {c.provider === "calcom" ? "Cal.com (reservas)" : "Meta"}: {c.external_account_name ?? "Página"} · <span className={c.status === "activa" ? "text-emerald-700" : "text-rose-700"}>{c.status.replace("_", " ")}</span>
                    {c.last_lead_at ? <span className="text-stone-500"> · último lead {formatDateTime(c.last_lead_at)}</span> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-stone-600">Sin conexión. Mientras tanto puedes importar el CSV de Meta.</p>}
          </Card>
          <Card className="ring-rose-200">
            <CardTitle>Zona de peligro</CardTitle>
            <DeleteCompanyForm companyId={id} companyName={company.trade_name} blocked={(commissions ?? 0) + (settlements ?? 0) > 0} />
          </Card>
        </div>
      </div>
    </>
  );
}
