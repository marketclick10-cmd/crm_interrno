import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { formAnswers } from "@/lib/data/leads";
import { sendEmail } from "./email";
import { newLeadEmail } from "./new-lead";

interface Deps {
  admin: SupabaseClient<Database>;
  siteUrl: string;
  resendApiKey?: string;
  from: string;
  fetchImpl?: typeof fetch;
}

/**
 * Trabajo «notify_new_lead»: email inmediato al reformista con los datos del lead.
 * Destinatarios: los emails de avisos de la empresa; si no hay, los usuarios de la empresa.
 * Los avisos de más de 24 h de antigüedad (cola atascada) se omiten para no confundir.
 */
export async function notifyNewLead(deps: Deps, payload: { lead_id: string }) {
  const { data: lead, error } = await deps.admin
    .from("leads")
    .select("id, company_id, full_name, phone_e164, email, municipality, received_at, form_answers, is_duplicate, anonymized_at, companies(trade_name, notify_emails, status)")
    .eq("id", payload.lead_id)
    .maybeSingle();
  if (error) throw error;
  if (!lead || lead.anonymized_at) return { skipped: "lead no disponible" };

  const record = async (status: "enviado" | "omitido" | "fallido", recipient: string, extra: { provider_message_id?: string; error?: string } = {}) => {
    await deps.admin.from("notifications").insert({
      company_id: lead.company_id, lead_id: lead.id, channel: "email", template: "lead_nuevo", recipient, status,
      sent_at: status === "enviado" ? new Date().toISOString() : null, ...extra,
    });
  };

  if (lead.companies?.status === "baja") return record("omitido", "-", { error: "Empresa de baja" });
  if (Date.now() - new Date(lead.received_at).getTime() > 24 * 3_600_000) {
    return record("omitido", "-", { error: "Aviso con más de 24 h en cola" });
  }

  let to = (lead.companies?.notify_emails ?? []).filter(Boolean);
  if (to.length === 0) {
    const { data: members } = await deps.admin
      .from("company_members").select("profiles!company_members_user_id_fkey(email)").eq("company_id", lead.company_id);
    to = (members ?? []).map((m) => m.profiles?.email).filter((e): e is string => Boolean(e));
  }
  if (to.length === 0) return record("omitido", "-", { error: "La empresa no tiene emails de aviso ni usuarios" });

  const content = newLeadEmail({
    companyName: lead.companies?.trade_name ?? "",
    leadUrl: `${deps.siteUrl}/panel/leads/${lead.id}`,
    fullName: lead.full_name,
    phone: lead.phone_e164,
    email: lead.email,
    municipality: lead.municipality,
    receivedAt: lead.received_at,
    answers: formAnswers(lead.form_answers),
    isDuplicate: lead.is_duplicate,
  });

  try {
    const sent = await sendEmail({ to, ...content }, { apiKey: deps.resendApiKey, from: deps.from, fetchImpl: deps.fetchImpl });
    await record("enviado", to.join(", "), { provider_message_id: sent.id });
    await deps.admin.from("lead_events").insert({
      lead_id: lead.id, company_id: lead.company_id, event_type: "aviso_enviado", actor_kind: "sistema",
      metadata: { canal: "email", destinatarios: to.length },
    });
    return { sent: to.length };
  } catch (err) {
    await record("fallido", to.join(", "), { error: err instanceof Error ? err.message.slice(0, 500) : String(err) });
    throw err;
  }
}
