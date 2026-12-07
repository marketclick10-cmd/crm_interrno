import "server-only";
import { createClient } from "@/lib/supabase/server";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain/lead-status";
import { NO_CAMPAIGN } from "@/lib/domain/campaign";

export const PAGE_SIZE = 30;

export interface LeadFilters {
  companyId?: string;
  status?: LeadStatus | "abiertos" | "duplicados";
  q?: string;
  /** Nombre de la campaña, o NO_CAMPAIGN para los leads sin campaña. */
  campaign?: string;
  page?: number;
}

/** Lee y valida los filtros de la URL. */
export function parseLeadFilters(params: Record<string, string | string[] | undefined>): LeadFilters {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const status = one("estado");
  const page = Number(one("p") ?? "1");
  return {
    companyId: one("empresa") || undefined,
    status:
      status && ([...LEAD_STATUSES, "abiertos", "duplicados"] as string[]).includes(status)
        ? (status as LeadFilters["status"])
        : undefined,
    q: one("q")?.trim().slice(0, 80) || undefined,
    campaign: one("campana")?.slice(0, 120) || undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

const LIST_COLUMNS =
  "id, company_id, full_name, phone_e164, email, municipality, status, received_at, external_created_at, last_status_change_at, is_duplicate, source, form_answers, anonymized_at, campaign, companies(trade_name)";

/** Lista de leads (RLS limita lo visible a la empresa del usuario o a la agencia). */
export async function listLeads(filters: LeadFilters) {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("leads")
    .select(LIST_COLUMNS, { count: "exact" })
    .order("received_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (filters.companyId) query = query.eq("company_id", filters.companyId);
  if (filters.status === "abiertos") {
    query = query.in("status", ["nuevo", "contactado", "visita_programada", "presupuesto_enviado"]).eq("is_duplicate", false);
  } else if (filters.status === "duplicados") {
    query = query.eq("is_duplicate", true);
  } else if (filters.status) {
    query = query.eq("status", filters.status).eq("is_duplicate", false);
  }
  if (filters.campaign === NO_CAMPAIGN) query = query.is("campaign", null);
  else if (filters.campaign) query = query.eq("campaign", filters.campaign);
  if (filters.q) {
    // Búsqueda por nombre, teléfono, email o municipio. Se escapan los comodines.
    const term = filters.q.replace(/[%_,()\\]/g, " ").trim();
    const digits = term.replace(/\D/g, "");
    const ors = [`full_name.ilike.%${term}%`, `email.ilike.%${term}%`, `municipality.ilike.%${term}%`];
    if (digits.length >= 3) ors.push(`phone_e164.ilike.%${digits}%`);
    query = query.or(ors.join(","));
  }

  const { data, count, error } = await query;
  if (error) throw error;
  return { leads: data ?? [], total: count ?? 0, page, pageSize: PAGE_SIZE };
}

export interface CampaignRow {
  campaign: string | null;
  companyId: string;
  total: number;
  open: number;
  accepted: number;
  lastLeadAt: string | null;
}

/**
 * Leads agrupados por campaña y empresa (RLS: la agencia ve todo, un reformista lo suyo).
 * `since` limita a los leads recibidos desde esa fecha.
 */
export async function campaignSummary(opts: { companyId?: string; since?: Date } = {}): Promise<CampaignRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campaign_summary", {
    p_company_id: opts.companyId,
    p_since: opts.since?.toISOString(),
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    campaign: r.campaign ?? null,
    companyId: r.company_id,
    total: Number(r.total),
    open: Number(r.abiertos),
    accepted: Number(r.aceptados),
    lastLeadAt: r.ultimo ?? null,
  }));
}

/** Nombres de campaña distintos, para el desplegable del filtro. */
export async function listCampaignNames(companyId?: string) {
  const rows = await campaignSummary({ companyId });
  const names = [...new Set(rows.map((r) => r.campaign).filter((c): c is string => Boolean(c)))];
  return { names: names.sort((a, b) => a.localeCompare(b, "es")), hasUncategorized: rows.some((r) => !r.campaign) };
}

export type LeadListItem = Awaited<ReturnType<typeof listLeads>>["leads"][number];

/** Ficha completa de un lead con presupuestos, comisiones e historial. */
export async function getLeadDetail(id: string) {
  const supabase = await createClient();
  const { data: lead, error } = await supabase
    .from("leads")
    .select("*, companies(id, trade_name, company_settings(known_contact_window_hours, attribution_window_months))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!lead) return null;

  const [quotes, commissions, events, original, duplicates] = await Promise.all([
    supabase.from("quotes").select("*").eq("lead_id", id).order("created_at"),
    supabase.from("commissions").select("*").eq("lead_id", id),
    supabase
      .from("lead_events")
      .select("*, profiles(full_name, email)")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    lead.duplicate_of_lead_id
      ? supabase.from("leads").select("id, full_name, status, received_at").eq("id", lead.duplicate_of_lead_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("leads").select("id, received_at, source").eq("duplicate_of_lead_id", id).order("received_at"),
  ]);

  return {
    lead,
    quotes: quotes.data ?? [],
    commissions: commissions.data ?? [],
    events: events.data ?? [],
    original: original.data,
    duplicates: duplicates.data ?? [],
  };
}

export type LeadDetail = NonNullable<Awaited<ReturnType<typeof getLeadDetail>>>;

/** Respuestas del formulario normalizadas a [{pregunta, respuesta}]. */
export function formAnswers(value: unknown): Array<{ pregunta: string; respuesta: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .filter((a): a is { pregunta: unknown; respuesta: unknown } => typeof a === "object" && a !== null)
    .map((a) => ({ pregunta: String(a.pregunta ?? ""), respuesta: String(a.respuesta ?? "") }))
    .filter((a) => a.pregunta || a.respuesta);
}
