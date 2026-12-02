-- =============================================================================
-- Migración 0300: Row Level Security y privilegios
-- BORRADOR PARA REVISIÓN (Fase 0)
--
-- Dos capas:
--   1. Privilegios: por defecto los usuarios (rol «authenticated») solo pueden
--      LEER. Las escrituras van por funciones RPC (migración 0200) salvo unas
--      pocas tablas de configuración que gestiona la agencia.
--   2. RLS: cada fila solo es visible para la agencia o para los miembros de su
--      empresa. «anon» no ve nada.
-- El servidor usa la clave service_role (salta RLS) solo para: webhook de Meta,
-- trabajos en segundo plano, cron y URLs firmadas de Storage.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Privilegios base
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, public;

grant select on
  public.profiles, public.agency_members, public.agency_settings,
  public.companies, public.company_settings, public.company_members,
  public.lead_connection_forms, public.leads, public.lead_events,
  public.quotes, public.commissions, public.settlements,
  public.verification_samples, public.verification_checks,
  public.notifications, public.audit_log
to authenticated;

-- El token cifrado nunca se puede leer desde la API, ni siquiera por un admin.
grant select (
  id, company_id, provider, external_account_id, external_account_name, status,
  credentials_hint, credentials_expires_at, last_checked_at, last_sync_at,
  last_lead_at, last_error, created_at, updated_at
) on public.lead_connections to authenticated;

-- Escrituras directas permitidas (además, filtradas por RLS):
grant update (full_name, phone)                                    on public.profiles         to authenticated;
grant insert, delete                                               on public.agency_members   to authenticated;
grant update                                                       on public.agency_settings  to authenticated;
grant insert, update                                               on public.companies        to authenticated;
grant update (commission_rate, attribution_window_months, status_update_deadline_days,
              escalation_days, quote_followup_days, known_contact_window_hours, retention_months)
                                                                   on public.company_settings to authenticated;
grant insert, update (role), delete                                on public.company_members  to authenticated;
grant insert (company_id, provider, external_account_id, external_account_name),
      update (external_account_name, status)                       on public.lead_connections to authenticated;
grant insert, update (name, is_active), delete                     on public.lead_connection_forms to authenticated;
grant update (full_name, phone_e164, phone_raw, email, municipality, postal_code, company_id)
                                                                   on public.leads            to authenticated;
grant update (internal_notes)                                      on public.settlements      to authenticated;

-- jobs e inbound_webhook_events: sin ningún privilegio para usuarios.

-- -----------------------------------------------------------------------------
-- 2. Activar RLS en todas las tablas
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    -- Sin FORCE: las funciones RPC «security definer» (propiedad de postgres)
    -- aplican sus propias comprobaciones de permisos al principio.
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Políticas
-- Convención: (select auth.uid()) y funciones «private.*» envueltas en select
-- para que Postgres las evalúe una vez por consulta y no por fila.
-- -----------------------------------------------------------------------------

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_agency_admin()) or private.shares_company_with(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- agency_members / agency_settings: solo agencia
create policy agency_members_select on public.agency_members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_agency_admin()));
create policy agency_members_insert on public.agency_members for insert to authenticated
  with check ((select private.is_agency_admin()));
create policy agency_members_delete on public.agency_members for delete to authenticated
  using ((select private.is_agency_admin()) and user_id <> (select auth.uid()));  -- no te puedes quitar a ti mismo

create policy agency_settings_select on public.agency_settings for select to authenticated
  using ((select private.is_agency_admin()));
create policy agency_settings_update on public.agency_settings for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

-- companies
create policy companies_select on public.companies for select to authenticated
  using ((select private.is_agency_admin()) or private.is_company_member(id));
create policy companies_insert on public.companies for insert to authenticated
  with check ((select private.is_agency_admin()));
create policy companies_update on public.companies for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

-- company_settings: la empresa ve sus condiciones (p. ej. su % de comisión); solo la agencia las cambia
create policy company_settings_select on public.company_settings for select to authenticated
  using (private.has_company_access(company_id));
create policy company_settings_update on public.company_settings for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

-- company_members: la agencia gestiona todo; el titular puede añadir/quitar «company_member» de su empresa
create policy company_members_select on public.company_members for select to authenticated
  using (private.has_company_access(company_id));
create policy company_members_insert on public.company_members for insert to authenticated
  with check (
    (select private.is_agency_admin())
    or (private.is_company_owner(company_id) and role = 'company_member')
  );
create policy company_members_update on public.company_members for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));
create policy company_members_delete on public.company_members for delete to authenticated
  using (
    (select private.is_agency_admin())
    or (private.is_company_owner(company_id) and role = 'company_member')
  );

-- Conexiones con Meta: solo agencia
create policy lead_connections_all on public.lead_connections for all to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));
create policy lead_connection_forms_all on public.lead_connection_forms for all to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

-- Leads e historial: agencia o miembros de la empresa. Altas y cambios de estado por RPC.
create policy leads_select on public.leads for select to authenticated
  using (private.has_company_access(company_id));
create policy leads_update_agency on public.leads for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

create policy lead_events_select on public.lead_events for select to authenticated
  using (private.has_company_access(company_id));

-- Dinero
create policy quotes_select on public.quotes for select to authenticated
  using (private.has_company_access(company_id));
create policy commissions_select on public.commissions for select to authenticated
  using (private.has_company_access(company_id));
-- La empresa no ve los borradores de liquidación, solo las ya enviadas.
create policy settlements_select on public.settlements for select to authenticated
  using ((select private.is_agency_admin())
         or (private.is_company_member(company_id) and status <> 'borrador'));
create policy settlements_update_agency on public.settlements for update to authenticated
  using ((select private.is_agency_admin())) with check ((select private.is_agency_admin()));

-- Control interno: solo agencia
create policy verification_samples_select on public.verification_samples for select to authenticated
  using ((select private.is_agency_admin()));
create policy verification_checks_select on public.verification_checks for select to authenticated
  using ((select private.is_agency_admin()));
create policy notifications_select on public.notifications for select to authenticated
  using ((select private.is_agency_admin()));
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select private.is_agency_admin()));

-- jobs, inbound_webhook_events: RLS activo y ninguna política → solo service_role.
