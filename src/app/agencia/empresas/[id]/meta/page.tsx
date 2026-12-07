import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { Card, CardTitle, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { MetaConnectionActions, MetaConnectionForm } from "@/components/agency/meta-connection";
import { FormCampaignEditor } from "@/components/agency/campaign-forms";
import { disconnectMeta, setFormActive } from "@/lib/actions/meta";
import { formatDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Conexión con Meta" };

const CONNECTION_LABEL = {
  pendiente: ["Pendiente de probar", "tone-amber"],
  activa: ["Activa", "tone-green"],
  error: ["Con errores", "tone-red"],
  token_caducado: ["Token caducado o sin permisos", "tone-red"],
  desconectada: ["Desconectada", "tone-gray"],
} as const;

export default async function MetaConnectionPage({ params }: PageProps<"/agencia/empresas/[id]/meta">) {
  await requireAgency();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: company }, { data: conn }] = await Promise.all([
    supabase.from("companies").select("id, trade_name").eq("id", id).maybeSingle(),
    supabase
      .from("lead_connections")
      .select("id, external_account_id, external_account_name, status, credentials_hint, last_checked_at, last_sync_at, last_lead_at, last_error, lead_connection_forms(id, external_form_id, name, campaign_label, is_active, auto_detected, last_sync_at)")
      .eq("company_id", id).eq("provider", "meta").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!company) notFound();
  const { count: connLeads } = conn
    ? await supabase.from("leads").select("id", { count: "exact", head: true }).eq("connection_id", conn.id)
    : { count: 0 };
  const [label, tone] = conn ? CONNECTION_LABEL[conn.status] : CONNECTION_LABEL.pendiente;
  const webhookUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/api/meta/webhook`;

  return (
    <>
      <ButtonLink href={`/agencia/empresas/${id}` as Route} variant="ghost" size="sm" className="-ml-3 mb-2">← {company.trade_name}</ButtonLink>
      <PageHeader title="Conexión con Meta" subtitle={company.trade_name} />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          {conn ? (
            <Card>
              <CardTitle action={<Badge className={tone}>{label}</Badge>}>{conn.external_account_name ?? "Página"} · {conn.external_account_id}</CardTitle>
              <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-stone-500">Token</dt><dd>{conn.credentials_hint ?? "Sin token"}</dd>
                <dt className="text-stone-500">Último lead recibido</dt><dd>{conn.last_lead_at ? formatDateTime(conn.last_lead_at) : "—"}</dd>
                <dt className="text-stone-500">Última sincronización</dt><dd>{conn.last_sync_at ? formatDateTime(conn.last_sync_at) : "—"}</dd>
                <dt className="text-stone-500">Última comprobación</dt><dd>{conn.last_checked_at ? formatDateTime(conn.last_checked_at) : "—"}</dd>
              </dl>
              {conn.last_error ? <p className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{conn.last_error}</p> : null}
              {conn.credentials_hint ? <MetaConnectionActions connectionId={conn.id} /> : null}
            </Card>
          ) : null}

          {conn ? (
            <Card>
              <CardTitle>Formularios</CardTitle>
              {conn.lead_connection_forms.length === 0 ? (
                <p className="text-sm text-stone-600">Sin formularios. «Probar conexión» los carga de la página.</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {conn.lead_connection_forms.map((f) => (
                    <li key={f.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{f.name ?? "Sin nombre"} {f.auto_detected ? <Badge className="tone-amber ml-1">Detectado solo</Badge> : null}</p>
                        <p className="font-mono text-xs text-stone-500">{f.external_form_id}{f.last_sync_at ? ` · sincronizado ${formatDateTime(f.last_sync_at)}` : ""}</p>
                        <FormCampaignEditor formId={f.id} label={f.campaign_label} formName={f.name} />
                      </div>
                      <form action={setFormActive}>
                        <input type="hidden" name="form_id" value={f.id} />
                        <input type="hidden" name="active" value={f.is_active ? "0" : "1"} />
                        <button type="submit" className={`text-xs font-semibold ${f.is_active ? "text-emerald-700" : "text-stone-500"} hover:underline`}>
                          {f.is_active ? "Activo (desactivar)" : "Inactivo (activar)"}
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-stone-500">«Campaña» es el nombre con el que verás los leads de cada formulario en el panel. Si lo dejas vacío se usa el nombre del formulario. Los formularios nuevos de la página se añaden solos en la sincronización de cada hora.</p>
              <p className="mt-1 text-xs text-stone-500">Los leads de un formulario inactivo siguen entrando por el webhook, pero no se sincronizan cada hora.</p>
            </Card>
          ) : null}

          <Card>
            <CardTitle>{conn ? "Cambiar datos o token" : "Conectar página"}</CardTitle>
            <MetaConnectionForm
              companyId={id}
              current={conn ? { id: conn.id, page_id: conn.external_account_id, page_name: conn.external_account_name, has_token: Boolean(conn.credentials_hint), has_leads: (connLeads ?? 0) > 0 } : null}
            />
          </Card>

          {conn && conn.status !== "desconectada" ? (
            <form action={disconnectMeta}>
              <input type="hidden" name="connection_id" value={conn.id} />
              <button type="submit" className="text-sm text-rose-700 hover:underline">Desconectar y borrar el token</button>
            </form>
          ) : null}
        </div>

        <Card className="h-fit text-sm">
          <CardTitle>Pasos (resumen)</CardTitle>
          <ol className="list-decimal space-y-2 pl-5 text-stone-700">
            <li>En el portfolio comercial del cliente, comparte la <strong>página</strong> con Construye Digital como socio (ya lo hacéis).</li>
            <li>En el portfolio de Construye Digital, asigna esa página al <strong>usuario del sistema</strong> con la tarea «Anunciar» (o control total).</li>
            <li>Si el cliente usa el <strong>Gestor de acceso a clientes potenciales</strong>, añade la app de Construye Digital como CRM de esa página.</li>
            <li>Pega aquí el ID de la página y el token del usuario del sistema → <strong>Guardar</strong>.</li>
            <li><strong>Probar conexión</strong> (carga los formularios y muestra el último lead) → <strong>Suscribir página al webhook</strong>.</li>
            <li>Envía un lead con la <strong>herramienta de pruebas de anuncios para clientes potenciales</strong> de Meta y comprueba que aparece en Leads.</li>
          </ol>
          <p className="mt-3 text-stone-600">URL del webhook (se configura una sola vez en la app de Meta):</p>
          <p className="mt-1 break-all rounded-lg bg-stone-100 p-2 font-mono text-xs">{webhookUrl}</p>
          <p className="mt-3 text-stone-600">La guía completa está en el README del proyecto.</p>
        </Card>
      </div>
    </>
  );
}
