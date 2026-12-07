import "server-only";
import { createClient } from "@/lib/supabase/server";
import { startOfMonthMadridISO, todayMadrid } from "@/lib/domain/dates";
import { toCents } from "@/lib/domain/money";
import { OPEN_STATUSES } from "@/lib/domain/lead-status";

export async function listCompanies() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .select("id, trade_name, status, joined_on, service_area, company_settings(commission_rate)")
    .order("trade_name");
  if (error) throw error;
  return data ?? [];
}

/** Resumen por empresa para el dashboard de agencia. */
export async function companyOverview() {
  const supabase = await createClient();
  const monthFrom = startOfMonthMadridISO();
  const monthStart = todayMadrid().slice(0, 8) + "01";
  const [companies, monthLeads, openLeads, monthComm, pendingComm] = await Promise.all([
    supabase.from("companies").select("id, trade_name, status, company_settings(status_update_deadline_days, escalation_days, quote_followup_days)").order("trade_name"),
    supabase.from("leads").select("company_id, status, received_at, first_response_at").eq("is_duplicate", false).gte("received_at", monthFrom),
    supabase.from("leads").select("company_id, status, last_status_change_at").eq("is_duplicate", false).in("status", [...OPEN_STATUSES]),
    supabase.from("commissions").select("company_id, commission_amount, base_amount").is("voided_at", null).gte("accepted_on", monthStart),
    supabase.from("commissions").select("company_id, commission_amount").is("voided_at", null).is("settlement_id", null),
  ]);

  const now = Date.now();
  return (companies.data ?? []).map((c) => {
    const s = c.company_settings;
    const deadlineDays = s?.status_update_deadline_days ?? 3;
    const quoteDays = s?.quote_followup_days ?? 15;
    const leads = (monthLeads.data ?? []).filter((l) => l.company_id === c.id);
    const open = (openLeads.data ?? []).filter((l) => l.company_id === c.id);
    const stale = open.filter((l) => {
      const limit = (l.status === "presupuesto_enviado" ? quoteDays : deadlineDays) * 86_400_000;
      return now - new Date(l.last_status_change_at).getTime() > limit;
    });
    const comm = (monthComm.data ?? []).filter((x) => x.company_id === c.id);
    return {
      id: c.id,
      name: c.trade_name,
      status: c.status,
      leadsMonth: leads.length,
      uncontacted: open.filter((l) => l.status === "nuevo").length,
      contactedIn24h: leads.filter(
        (l) => l.first_response_at && new Date(l.first_response_at).getTime() - new Date(l.received_at).getTime() <= 86_400_000,
      ).length,
      stale: stale.length,
      acceptedMonth: comm.length,
      acceptedAmountMonthCents: comm.reduce((t, x) => t + toCents(x.base_amount), 0),
      commissionMonthCents: comm.reduce((t, x) => t + toCents(x.commission_amount), 0),
      commissionPendingCents: (pendingComm.data ?? []).filter((x) => x.company_id === c.id).reduce((t, x) => t + toCents(x.commission_amount), 0),
    };
  });
}

/** Alertas técnicas: conexiones de Meta caídas, formularios nuevos detectados y cola atascada. */
export async function integrationAlerts() {
  const supabase = await createClient();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [conns, autoForms, health, newForms] = await Promise.all([
    supabase.from("lead_connections").select("id, company_id, external_account_name, status, last_error, companies(trade_name)").in("status", ["error", "token_caducado", "pendiente"]),
    supabase.from("lead_connection_forms").select("id, company_id, external_form_id, companies(trade_name)").eq("auto_detected", true).is("name", null),
    supabase.rpc("jobs_health"),
    supabase.from("lead_connection_forms")
      .select("id, company_id, name, campaign_label, companies(trade_name)")
      .eq("auto_detected", true).not("name", "is", null).gte("created_at", weekAgo),
  ]);
  const metaJobs = (health.data ?? []).find((j) => j.kind === "meta_fetch_lead");
  return {
    connections: conns.data ?? [],
    autoForms: autoForms.data ?? [],
    /** Formularios añadidos solos en los últimos 7 días (aviso informativo). */
    newForms: newForms.data ?? [],
    failedMetaJobs: Number(metaJobs?.failed ?? 0),
    stuckMetaJobs: metaJobs?.oldest_pending && Date.now() - new Date(metaJobs.oldest_pending).getTime() > 15 * 60_000 ? Number(metaJobs.pending) : 0,
  };
}
