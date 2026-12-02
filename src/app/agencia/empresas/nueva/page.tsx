import type { Metadata } from "next";
import { requireAgency } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/card";
import { CreateCompanyForm } from "@/components/agency/company-forms";

export const metadata: Metadata = { title: "Nueva empresa" };

export default async function NewCompanyPage() {
  await requireAgency();
  const supabase = await createClient();
  const { data: s } = await supabase.from("agency_settings").select("*").single();
  return (
    <>
      <PageHeader title="Nueva empresa" subtitle="Alta en un par de minutos. La conexión con Meta se hace después, desde la ficha (Fase 2)." />
      <CreateCompanyForm
        defaults={{
          commission_rate: s?.default_commission_rate ?? 0.05,
          attribution_window_months: s?.default_attribution_window_months ?? 12,
          status_update_deadline_days: s?.default_status_update_deadline_days ?? 3,
          escalation_days: s?.default_escalation_days ?? 3,
          quote_followup_days: s?.default_quote_followup_days ?? 15,
          known_contact_window_hours: s?.default_known_contact_window_hours ?? 48,
          retention_months: s?.default_retention_months ?? 24,
        }}
      />
    </>
  );
}
