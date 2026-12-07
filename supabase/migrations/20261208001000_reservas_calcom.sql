-- =============================================================================
-- Migración 1000: leads de reservas de llamada (Cal.com)
--
-- La campaña «CD | LEADS | PRESUPUESTOS | CALENDARIO» lleva a una web donde el
-- particular reserva una llamada en Cal.com. Cal.com avisa al CRM por webhook
-- (/api/cal/webhook) y la reserva entra como lead.
--
-- La configuración reutiliza las tablas de conexiones:
--   lead_connections       provider = 'calcom', external_account_id = usuario de Cal.com
--   lead_connection_forms  external_form_id = slug del evento (p. ej. «presupuestos»),
--                          campaign_label = campaña con la que entran sus leads.
-- =============================================================================

alter type public.lead_provider add value if not exists 'calcom';
alter type public.lead_source add value if not exists 'calendario';

-- Reprogramaciones y cancelaciones: se anotan en el historial del lead (sin
-- crear otro lead). Solo la usa el servidor (service_role).
create or replace function public.lead_external_note(
  p_provider text, p_external_id text, p_note text, p_metadata jsonb default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_lead public.leads;
begin
  select * into v_lead from public.leads
   where provider::text = p_provider and external_id = p_external_id;
  if not found then
    return null;
  end if;
  perform private.add_lead_event(v_lead, 'nota', null, null, null, left(p_note, 2000), coalesce(p_metadata, '{}'));
  return v_lead.id;
end $$;

revoke execute on function public.lead_external_note(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.lead_external_note(text, text, text, jsonb) to service_role;
