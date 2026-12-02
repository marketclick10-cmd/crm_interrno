import "server-only";
import { createClient } from "@/lib/supabase/server";
import { startOfMonthMadridISO, todayMadrid } from "@/lib/domain/dates";
import { toCents } from "@/lib/domain/money";

/**
 * Contadores del mes en curso para una empresa (o todas, si es la agencia y no se indica).
 * Los duplicados no cuentan.
 */
export async function monthCounters(companyId?: string) {
  const supabase = await createClient();
  const from = startOfMonthMadridISO();
  const monthStart = todayMadrid().slice(0, 8) + "01";

  let leadsQ = supabase.from("leads").select("status, first_response_at, received_at").eq("is_duplicate", false).gte("received_at", from);
  let quotesQ = supabase.from("quotes").select("status, amount_net, accepted_on, sent_on").gte("sent_on", monthStart);
  let acceptedQ = supabase.from("quotes").select("amount_net").eq("status", "aceptado").gte("accepted_on", monthStart);
  let commQ = supabase.from("commissions").select("commission_amount").is("voided_at", null).gte("accepted_on", monthStart);
  if (companyId) {
    leadsQ = leadsQ.eq("company_id", companyId);
    quotesQ = quotesQ.eq("company_id", companyId);
    acceptedQ = acceptedQ.eq("company_id", companyId);
    commQ = commQ.eq("company_id", companyId);
  }
  const [leads, quotes, accepted, comm] = await Promise.all([leadsQ, quotesQ, acceptedQ, commQ]);
  const rows = leads.data ?? [];
  return {
    received: rows.length,
    contacted: rows.filter((l) => l.status !== "nuevo").length,
    contactedIn24h: rows.filter(
      (l) => l.first_response_at && new Date(l.first_response_at).getTime() - new Date(l.received_at).getTime() <= 24 * 3_600_000,
    ).length,
    quotesSent: (quotes.data ?? []).length,
    accepted: (accepted.data ?? []).length,
    acceptedAmountCents: (accepted.data ?? []).reduce((s, q) => s + toCents(q.amount_net), 0),
    commissionCents: (comm.data ?? []).reduce((s, c) => s + toCents(c.commission_amount), 0),
  };
}
