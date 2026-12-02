-- =============================================================================
-- Migración 0200: funciones auxiliares, triggers y reglas de negocio
-- BORRADOR PARA REVISIÓN (Fase 0)
--
-- Principio: las reglas de negocio (estados, 48 h, comisiones, liquidaciones)
-- viven en la base de datos, dentro de funciones RPC «security definer» que
-- comprueban permisos al principio. Así ninguna ruta (app, API, script) puede
-- saltárselas, y se prueban directamente con tests contra Postgres.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Identidad de quien llama
-- -----------------------------------------------------------------------------
create or replace function private.jwt_role()
returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
$$;

-- Servidor de confianza: clave service_role o conexión directa (migraciones, pg_cron).
-- Las peticiones de usuarios por la API siempre llevan JWT con rol anon/authenticated.
create or replace function private.is_trusted()
returns boolean language sql stable set search_path = '' as $$
  select private.jwt_role() in ('service_role', '');
$$;

create or replace function private.is_agency_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.agency_members am where am.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_company_member(p_company_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members cm
    where cm.company_id = p_company_id and cm.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_company_owner(p_company_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members cm
    where cm.company_id = p_company_id and cm.user_id = (select auth.uid())
      and cm.role = 'company_owner'
  );
$$;

create or replace function private.has_company_access(p_company_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_agency_admin() or private.is_company_member(p_company_id);
$$;

-- ¿Comparto empresa con este usuario? (para ver nombres en el historial)
create or replace function private.shares_company_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.company_members mine
    join public.company_members theirs on theirs.company_id = mine.company_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

create or replace function private.current_actor_kind()
returns public.actor_kind language sql stable set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 'sistema'::public.actor_kind
    when private.is_agency_admin()   then 'agencia'::public.actor_kind
    else 'empresa'::public.actor_kind
  end;
$$;

create or replace function private.today_madrid()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Madrid')::date;
$$;

create or replace function private.to_madrid_date(p timestamptz)
returns date language sql stable set search_path = '' as $$
  select (p at time zone 'Europe/Madrid')::date;
$$;

-- -----------------------------------------------------------------------------
-- Utilidades: updated_at, auditoría, cola de trabajos
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'agency_settings', 'companies', 'company_settings', 'lead_connections',
    'leads', 'quotes', 'settlements', 'commissions', 'verification_checks'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;
end $$;

create or replace function private.audit(
  p_action text, p_entity_type text, p_entity_id text, p_company_id uuid,
  p_before jsonb default null, p_after jsonb default null
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, actor_kind, action, entity_type, entity_id, company_id, before, after)
  values ((select auth.uid()), private.current_actor_kind(), p_action, p_entity_type, p_entity_id,
          p_company_id, p_before, p_after);
$$;

create or replace function private.enqueue_job(
  p_kind text, p_payload jsonb, p_dedupe_key text default null, p_run_after timestamptz default now()
) returns void language sql security definer set search_path = '' as $$
  insert into public.jobs (kind, payload, dedupe_key, run_after)
  values (p_kind, p_payload, p_dedupe_key, p_run_after)
  on conflict (dedupe_key) do nothing;
$$;

-- -----------------------------------------------------------------------------
-- Altas automáticas
-- -----------------------------------------------------------------------------
-- Perfil al crear un usuario en Supabase Auth (alta por invitación).
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Ajustes por defecto al crear una empresa.
create or replace function private.create_company_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.company_settings (
    company_id, commission_rate, attribution_window_months, status_update_deadline_days,
    escalation_days, quote_followup_days, known_contact_window_hours, retention_months)
  select new.id, s.default_commission_rate, s.default_attribution_window_months,
         s.default_status_update_deadline_days, s.default_escalation_days,
         s.default_quote_followup_days, s.default_known_contact_window_hours,
         s.default_retention_months
  from public.agency_settings s;
  return new;
end $$;

create trigger create_company_settings
  after insert on public.companies
  for each row execute function private.create_company_settings();

-- Auditoría de cambios de ajustes (sobre todo el % de comisión).
create or replace function private.audit_company_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if to_jsonb(old) - 'updated_at' is distinct from to_jsonb(new) - 'updated_at' then
    perform private.audit('company_settings.update', 'company_settings', new.company_id::text,
                          new.company_id, to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end $$;

create trigger audit_company_settings
  after update on public.company_settings
  for each row execute function private.audit_company_settings();

-- -----------------------------------------------------------------------------
-- Leads: ventana de atribución, historial inmutable, auditoría
-- -----------------------------------------------------------------------------
create or replace function private.set_attribution_end()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.attribution_ends_at := new.attribution_starts_at
                             + make_interval(months => new.attribution_window_months);
  return new;
end $$;

create trigger set_attribution_end
  before insert or update of attribution_starts_at, attribution_window_months on public.leads
  for each row execute function private.set_attribution_end();

-- lead_events: solo inserción. La única excepción es la anonimización (RGPD),
-- que borra notas libres activando app.anonymizing dentro de su transacción.
create or replace function private.lead_events_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('app.anonymizing', true) = 'on' then
    return new;
  end if;
  raise exception 'El historial de un lead no se puede modificar ni borrar'
    using errcode = 'P0001';
end $$;

create trigger lead_events_immutable
  before update or delete on public.lead_events
  for each row execute function private.lead_events_immutable();

create trigger lead_events_no_truncate
  before truncate on public.lead_events
  for each statement execute function private.lead_events_immutable();

-- Correcciones directas de datos de contacto hechas por la agencia (sin copiar datos personales).
create or replace function private.audit_lead_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_changed text[];
begin
  if (select auth.uid()) is null or current_setting('app.anonymizing', true) = 'on' then
    return new;
  end if;
  select array_agg(n.key order by n.key) into v_changed
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key in ('full_name', 'phone_e164', 'phone_raw', 'email', 'municipality', 'postal_code', 'company_id');
  if v_changed is not null then
    perform private.audit('lead.update', 'lead', new.id::text, new.company_id,
                          jsonb_build_object('fields', v_changed, 'company_id', old.company_id),
                          jsonb_build_object('company_id', new.company_id));
  end if;
  return new;
end $$;

create trigger audit_lead_update
  after update on public.leads
  for each row execute function private.audit_lead_update();

create or replace function private.add_lead_event(
  p_lead public.leads, p_type public.lead_event_type,
  p_from public.lead_status default null, p_to public.lead_status default null,
  p_reason text default null, p_note text default null, p_metadata jsonb default '{}'
) returns void language sql security definer set search_path = '' as $$
  insert into public.lead_events (lead_id, company_id, event_type, actor_id, actor_kind,
                                  from_status, to_status, reason, note, metadata)
  values (p_lead.id, p_lead.company_id, p_type, (select auth.uid()), private.current_actor_kind(),
          p_from, p_to, p_reason, p_note, coalesce(p_metadata, '{}'));
$$;

-- -----------------------------------------------------------------------------
-- RPC: entrada de leads (webhook, sincronización, CSV, manual)
-- Idempotente por (provider, external_id). Detecta duplicados por teléfono/email
-- dentro de la ventana de atribución del lead original.
-- -----------------------------------------------------------------------------
create or replace function public.ingest_lead(p_lead jsonb)
returns table (lead_id uuid, was_created boolean, is_duplicate boolean, duplicate_of uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_company    uuid := (p_lead ->> 'company_id')::uuid;
  v_source     public.lead_source := (p_lead ->> 'source')::public.lead_source;
  v_provider   public.lead_provider := nullif(p_lead ->> 'provider', '')::public.lead_provider;
  v_ext_id     text := nullif(p_lead ->> 'external_id', '');
  v_ext_at     timestamptz := nullif(p_lead ->> 'external_created_at', '')::timestamptz;
  v_phone      text := nullif(p_lead ->> 'phone_e164', '');
  v_email      text := lower(nullif(trim(p_lead ->> 'email'), ''));
  v_start      timestamptz;
  v_window     int;
  v_original   uuid;
  v_lead       public.leads;
begin
  if not (private.is_trusted() or private.is_agency_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_source in ('meta_webhook', 'meta_sync') and not private.is_trusted() then
    raise exception 'Origen reservado al servidor' using errcode = '42501';
  end if;
  if (v_provider is null) <> (v_ext_id is null) then
    raise exception 'provider y external_id van juntos' using errcode = '22023';
  end if;

  -- Un lead a la vez por empresa: evita duplicados por carreras entre reenvíos.
  perform pg_advisory_xact_lock(hashtextextended('lead:' || v_company::text, 0));

  if v_ext_id is not null then
    select * into v_lead from public.leads l where l.provider = v_provider and l.external_id = v_ext_id;
    if found then
      return query select v_lead.id, false, v_lead.is_duplicate, v_lead.duplicate_of_lead_id;
      return;
    end if;
  end if;

  select cs.attribution_window_months into v_window
  from public.company_settings cs where cs.company_id = v_company;
  if v_window is null then
    raise exception 'Empresa desconocida' using errcode = 'P0002';
  end if;

  v_start := coalesce(least(v_ext_at, now()), now());

  if v_phone is not null or v_email is not null then
    select l.id into v_original
    from public.leads l
    where l.company_id = v_company
      and not l.is_duplicate
      and l.anonymized_at is null
      -- Dentro de la ventana en cualquier sentido: el que ya estaba en la base de
      -- datos es el original (cubre importaciones CSV de leads más antiguos).
      and l.attribution_ends_at > v_start
      and l.attribution_starts_at < v_start + make_interval(months => v_window)
      and ((v_phone is not null and l.phone_e164 = v_phone)
        or (v_email is not null and l.email = v_email))
    order by l.attribution_starts_at
    limit 1;
  end if;

  insert into public.leads (
    company_id, connection_id, source, provider, external_id, external_created_at,
    external_page_id, external_form_id, form_name, campaign_id, campaign_name,
    adset_id, adset_name, ad_id, ad_name, platform, is_organic,
    full_name, phone_e164, phone_raw, email, municipality, postal_code,
    form_answers, raw_payload, attribution_window_months, attribution_starts_at,
    attribution_ends_at, is_duplicate, duplicate_of_lead_id, created_by
  ) values (
    v_company, nullif(p_lead ->> 'connection_id', '')::uuid, v_source, v_provider, v_ext_id, v_ext_at,
    p_lead ->> 'external_page_id', p_lead ->> 'external_form_id', p_lead ->> 'form_name',
    p_lead ->> 'campaign_id', p_lead ->> 'campaign_name', p_lead ->> 'adset_id', p_lead ->> 'adset_name',
    p_lead ->> 'ad_id', p_lead ->> 'ad_name', p_lead ->> 'platform', (p_lead ->> 'is_organic')::boolean,
    nullif(trim(p_lead ->> 'full_name'), ''), v_phone, p_lead ->> 'phone_raw', v_email,
    nullif(trim(p_lead ->> 'municipality'), ''), nullif(trim(p_lead ->> 'postal_code'), ''),
    coalesce(p_lead -> 'form_answers', '[]'), p_lead -> 'raw_payload', v_window, v_start,
    v_start, -- el trigger set_attribution_end calcula el valor real
    v_original is not null, v_original, (select auth.uid())
  )
  returning * into v_lead;

  perform private.add_lead_event(v_lead, 'creado', null, 'nuevo', null, null,
    jsonb_build_object('source', v_source, 'external_id', v_ext_id, 'external_created_at', v_ext_at));

  if v_original is not null then
    perform private.add_lead_event(v_lead, 'duplicado_detectado', null, null, null, null,
      jsonb_build_object('duplicate_of', v_original));
    perform private.add_lead_event(
      (select l from public.leads l where l.id = v_original), 'contacto_repetido', null, null, null, null,
      jsonb_build_object('new_lead_id', v_lead.id, 'source', v_source));
  end if;

  -- Aviso inmediato (no para importaciones CSV de leads antiguos).
  if v_source <> 'csv_import' then
    perform private.enqueue_job('notify_new_lead', jsonb_build_object('lead_id', v_lead.id),
                                'notify_new_lead:' || v_lead.id);
  end if;

  if v_lead.connection_id is not null then
    update public.lead_connections c
       set last_lead_at = greatest(coalesce(c.last_lead_at, v_lead.received_at), v_lead.received_at)
     where c.id = v_lead.connection_id;
  end if;

  return query select v_lead.id, true, v_lead.is_duplicate, v_lead.duplicate_of_lead_id;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: cambio de estado
-- -----------------------------------------------------------------------------
create or replace function public.lead_change_status(
  p_lead_id          uuid,
  p_to               public.lead_status,
  p_discard_reason   public.discard_reason   default null,
  p_rejection_reason public.rejection_reason default null,
  p_note             text default null
) returns public.leads
language plpgsql security definer set search_path = '' as $$
declare
  v_lead   public.leads;
  v_from   public.lead_status;
  v_admin  boolean := private.is_agency_admin();
  v_hours  int;
  v_note   text := nullif(trim(p_note), '');
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found or not (v_admin or private.is_company_member(v_lead.company_id)) then
    raise exception 'Lead no encontrado' using errcode = 'P0002';
  end if;
  v_from := v_lead.status;

  if v_lead.anonymized_at is not null then
    raise exception 'Este lead está anonimizado y no se puede modificar' using errcode = 'P0001';
  end if;
  if v_lead.is_duplicate then
    raise exception 'Este lead es un duplicado: gestiona el lead original' using errcode = 'P0001';
  end if;
  if v_from = 'aceptado' and not v_admin then
    raise exception 'Un lead aceptado solo lo puede modificar la agencia' using errcode = 'P0001';
  end if;
  if p_to = v_from and p_to not in ('descartado', 'rechazado') then
    raise exception 'El lead ya está en ese estado' using errcode = 'P0001';
  end if;
  if p_to = 'nuevo' and not v_admin then
    raise exception 'Un lead no puede volver a «nuevo»' using errcode = 'P0001';
  end if;
  if p_to = 'aceptado' then
    raise exception 'Para marcarlo como aceptado registra el presupuesto aceptado (importe, fecha y archivo)'
      using errcode = 'P0001';
  end if;
  if p_to = 'presupuesto_enviado'
     and not exists (select 1 from public.quotes q where q.lead_id = p_lead_id) then
    raise exception 'Para pasar a «presupuesto enviado» añade el presupuesto con su importe sin IVA'
      using errcode = 'P0001';
  end if;

  if p_to = 'descartado' then
    if p_discard_reason is null then
      raise exception 'Indica el motivo del descarte' using errcode = 'P0001';
    end if;
    if p_discard_reason = 'otro' and v_note is null then
      raise exception 'Explica el motivo en la nota' using errcode = 'P0001';
    end if;
    if p_discard_reason = 'ya_era_cliente' and not v_admin then
      select cs.known_contact_window_hours into v_hours
      from public.company_settings cs where cs.company_id = v_lead.company_id;
      if now() > v_lead.received_at + make_interval(hours => v_hours) then
        raise exception 'Han pasado más de % h desde que llegó el lead. «Ya era cliente» solo puede marcarlo Construye Digital: escríbenos.', v_hours
          using errcode = 'P0001';
      end if;
    end if;
  end if;

  if p_to = 'rechazado' then
    if p_rejection_reason is null then
      raise exception 'Indica el motivo del rechazo' using errcode = 'P0001';
    end if;
    if p_rejection_reason = 'otro' and v_note is null then
      raise exception 'Explica el motivo en la nota' using errcode = 'P0001';
    end if;
  end if;

  update public.leads l set
    status                = p_to,
    discard_reason        = case when p_to = 'descartado' then p_discard_reason end,
    rejection_reason      = case when p_to = 'rechazado'  then p_rejection_reason end,
    status_note           = v_note,
    last_status_change_at = now(),
    first_response_at     = coalesce(l.first_response_at, case when p_to <> 'nuevo' then now() end),
    reminder_sent_at      = null,
    escalated_at          = null
  where l.id = p_lead_id
  returning * into v_lead;

  perform private.add_lead_event(
    v_lead, case when v_admin then 'correccion_admin' else 'cambio_estado' end::public.lead_event_type,
    v_from, p_to, coalesce(p_discard_reason::text, p_rejection_reason::text), v_note);

  if v_admin then
    perform private.audit('lead.status_change', 'lead', v_lead.id::text, v_lead.company_id,
      jsonb_build_object('status', v_from), jsonb_build_object('status', p_to,
        'reason', coalesce(p_discard_reason::text, p_rejection_reason::text)));
  end if;

  return v_lead;
end $$;

create or replace function public.lead_add_note(p_lead_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_lead public.leads;
begin
  select * into v_lead from public.leads where id = p_lead_id;
  if not found or not private.has_company_access(v_lead.company_id) then
    raise exception 'Lead no encontrado' using errcode = 'P0002';
  end if;
  if v_lead.anonymized_at is not null then
    raise exception 'Este lead está anonimizado' using errcode = 'P0001';
  end if;
  if nullif(trim(p_note), '') is null or length(p_note) > 4000 then
    raise exception 'La nota está vacía o es demasiado larga' using errcode = 'P0001';
  end if;
  perform private.add_lead_event(v_lead, 'nota', null, null, null, trim(p_note));
end $$;

-- -----------------------------------------------------------------------------
-- RPC: presupuestos y comisiones
-- -----------------------------------------------------------------------------
create or replace function private.check_quote_file_path(p_path text, p_quote public.quotes)
returns void language plpgsql set search_path = '' as $$
begin
  if p_path is not null and p_path not like
     p_quote.company_id::text || '/' || p_quote.lead_id::text || '/' || p_quote.id::text || '/%' then
    raise exception 'Ruta de archivo no válida' using errcode = '22023';
  end if;
end $$;

create or replace function private.recompute_settlement(p_settlement_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.settlements s set
    line_count       = coalesce(t.n, 0),
    total_base       = coalesce(t.base, 0),
    total_commission = coalesce(t.commission, 0)
  from (
    select count(*) as n, sum(c.base_amount) as base, sum(c.commission_amount) as commission
    from public.commissions c
    where c.settlement_id = p_settlement_id and c.voided_at is null
  ) t
  where s.id = p_settlement_id;
$$;

create or replace function public.quote_create(
  p_lead_id uuid, p_amount_net numeric, p_sent_on date,
  p_label text default 'Presupuesto', p_notes text default null
) returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare
  v_lead  public.leads;
  v_from  public.lead_status;
  v_quote public.quotes;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found or not private.has_company_access(v_lead.company_id) then
    raise exception 'Lead no encontrado' using errcode = 'P0002';
  end if;
  if v_lead.anonymized_at is not null or v_lead.is_duplicate then
    raise exception 'No se pueden añadir presupuestos a este lead' using errcode = 'P0001';
  end if;
  if p_amount_net is null or p_amount_net <= 0 or p_amount_net <> round(p_amount_net, 2) then
    raise exception 'Indica el importe sin IVA (en euros, máximo 2 decimales)' using errcode = 'P0001';
  end if;
  if p_sent_on is null or p_sent_on > private.today_madrid()
     or p_sent_on < private.to_madrid_date(v_lead.attribution_starts_at) then
    raise exception 'La fecha de envío no es válida' using errcode = 'P0001';
  end if;

  insert into public.quotes (lead_id, company_id, label, amount_net, sent_on, notes, created_by)
  values (v_lead.id, v_lead.company_id, coalesce(nullif(trim(p_label), ''), 'Presupuesto'),
          p_amount_net, p_sent_on, nullif(trim(p_notes), ''), (select auth.uid()))
  returning * into v_quote;

  perform private.add_lead_event(v_lead, 'presupuesto_creado', null, null, null, null,
    jsonb_build_object('quote_id', v_quote.id, 'amount_net', v_quote.amount_net));

  v_from := v_lead.status;
  if v_from not in ('presupuesto_enviado', 'aceptado') then
    update public.leads l set
      status = 'presupuesto_enviado', discard_reason = null, rejection_reason = null,
      last_status_change_at = now(), reminder_sent_at = null, escalated_at = null,
      first_response_at = coalesce(l.first_response_at, now())
    where l.id = v_lead.id
    returning * into v_lead;
    perform private.add_lead_event(v_lead, 'cambio_estado', v_from, 'presupuesto_enviado');
  end if;

  return v_quote;
end $$;

create or replace function public.quote_attach_file(
  p_quote_id uuid, p_file_path text, p_file_name text, p_file_mime text, p_file_size int
) returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare v_quote public.quotes;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or not private.has_company_access(v_quote.company_id) then
    raise exception 'Presupuesto no encontrado' using errcode = 'P0002';
  end if;
  if v_quote.status = 'aceptado' and not private.is_agency_admin() then
    raise exception 'El archivo de un presupuesto aceptado solo lo cambia la agencia' using errcode = 'P0001';
  end if;
  perform private.check_quote_file_path(p_file_path, v_quote);
  update public.quotes set file_path = p_file_path, file_name = p_file_name,
         file_mime = p_file_mime, file_size = p_file_size
  where id = p_quote_id returning * into v_quote;
  return v_quote;
end $$;

-- Aceptación: exige importe, fecha y archivo. Genera la comisión si está dentro de la ventana.
create or replace function public.quote_accept(
  p_quote_id    uuid,
  p_accepted_on date,
  p_amount_net  numeric default null,   -- importe final aceptado, si cambió
  p_file_path   text default null,
  p_file_name   text default null,
  p_file_mime   text default null,
  p_file_size   int  default null
) returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare
  v_quote  public.quotes;
  v_lead   public.leads;
  v_from   public.lead_status;
  v_rate   numeric(5,4);
  v_amount numeric(12,2);
  v_in_window boolean;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or not private.has_company_access(v_quote.company_id) then
    raise exception 'Presupuesto no encontrado' using errcode = 'P0002';
  end if;
  select * into v_lead from public.leads where id = v_quote.lead_id for update;
  if v_lead.anonymized_at is not null then
    raise exception 'Este lead está anonimizado' using errcode = 'P0001';
  end if;
  if v_quote.status = 'aceptado' then
    raise exception 'Este presupuesto ya está aceptado' using errcode = 'P0001';
  end if;

  v_amount := coalesce(p_amount_net, v_quote.amount_net);
  if v_amount <= 0 or v_amount <> round(v_amount, 2) then
    raise exception 'Indica el importe sin IVA (en euros, máximo 2 decimales)' using errcode = 'P0001';
  end if;
  if p_accepted_on is null then
    raise exception 'Indica la fecha de aceptación' using errcode = 'P0001';
  end if;
  if p_accepted_on > private.today_madrid()
     or p_accepted_on < private.to_madrid_date(v_lead.attribution_starts_at) then
    raise exception 'La fecha de aceptación no es válida' using errcode = 'P0001';
  end if;

  perform private.check_quote_file_path(p_file_path, v_quote);
  if coalesce(p_file_path, v_quote.file_path) is null then
    raise exception 'Sube el presupuesto aceptado (PDF o foto)' using errcode = 'P0001';
  end if;

  if v_amount <> v_quote.amount_net then
    perform private.add_lead_event(v_lead, 'presupuesto_modificado', null, null, null, null,
      jsonb_build_object('quote_id', v_quote.id, 'from', v_quote.amount_net, 'to', v_amount));
  end if;

  update public.quotes set
    status = 'aceptado', accepted_on = p_accepted_on, rejected_on = null, amount_net = v_amount,
    file_path = coalesce(p_file_path, file_path),
    file_name = coalesce(p_file_name, file_name),
    file_mime = coalesce(p_file_mime, file_mime),
    file_size = coalesce(p_file_size, file_size)
  where id = p_quote_id
  returning * into v_quote;

  v_in_window := p_accepted_on <= private.to_madrid_date(v_lead.attribution_ends_at);
  if v_in_window then
    select cs.commission_rate into v_rate from public.company_settings cs
    where cs.company_id = v_quote.company_id;
    insert into public.commissions (quote_id, lead_id, company_id, accepted_on, base_amount, rate, commission_amount)
    values (v_quote.id, v_quote.lead_id, v_quote.company_id, p_accepted_on, v_amount, v_rate,
            round(v_amount * v_rate, 2));
  end if;

  perform private.add_lead_event(v_lead, 'presupuesto_aceptado', null, null, null, null,
    jsonb_build_object('quote_id', v_quote.id, 'amount_net', v_amount,
                       'accepted_on', p_accepted_on, 'in_attribution_window', v_in_window));

  v_from := v_lead.status;
  if v_from <> 'aceptado' then
    update public.leads l set
      status = 'aceptado', discard_reason = null, rejection_reason = null,
      last_status_change_at = now(), reminder_sent_at = null, escalated_at = null,
      first_response_at = coalesce(l.first_response_at, now())
    where l.id = v_lead.id
    returning * into v_lead;
    perform private.add_lead_event(v_lead, 'cambio_estado', v_from, 'aceptado');
  end if;

  return v_quote;
end $$;

create or replace function public.quote_reject(p_quote_id uuid, p_note text default null)
returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare v_quote public.quotes; v_lead public.leads;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or not private.has_company_access(v_quote.company_id) then
    raise exception 'Presupuesto no encontrado' using errcode = 'P0002';
  end if;
  if v_quote.status <> 'enviado' then
    raise exception 'Solo se puede rechazar un presupuesto enviado. Si estaba aceptado, contacta con la agencia.'
      using errcode = 'P0001';
  end if;
  update public.quotes set status = 'rechazado', rejected_on = private.today_madrid()
  where id = p_quote_id returning * into v_quote;
  select * into v_lead from public.leads where id = v_quote.lead_id;
  perform private.add_lead_event(v_lead, 'presupuesto_rechazado', null, null, null,
    nullif(trim(p_note), ''), jsonb_build_object('quote_id', v_quote.id));
  return v_quote;
end $$;

-- Cambiar importe: la empresa solo antes de aceptar; la agencia también después,
-- siempre que la comisión no esté en una liquidación ya enviada.
create or replace function public.quote_update_amount(p_quote_id uuid, p_amount_net numeric, p_reason text)
returns public.quotes
language plpgsql security definer set search_path = '' as $$
declare
  v_quote public.quotes; v_old numeric(12,2); v_comm public.commissions;
  v_settlement_status public.settlement_status; v_lead public.leads;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or not private.has_company_access(v_quote.company_id) then
    raise exception 'Presupuesto no encontrado' using errcode = 'P0002';
  end if;
  if v_quote.status = 'aceptado' and not private.is_agency_admin() then
    raise exception 'El importe de un presupuesto aceptado solo lo corrige la agencia' using errcode = 'P0001';
  end if;
  if p_amount_net is null or p_amount_net <= 0 or p_amount_net <> round(p_amount_net, 2) then
    raise exception 'Importe no válido' using errcode = 'P0001';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Indica el motivo del cambio' using errcode = 'P0001';
  end if;

  select * into v_comm from public.commissions where quote_id = p_quote_id for update;
  if found and v_comm.settlement_id is not null then
    select s.status into v_settlement_status from public.settlements s where s.id = v_comm.settlement_id;
    if v_settlement_status not in ('borrador', 'en_disputa') then
      raise exception 'La comisión ya está en una liquidación enviada; devuélvela a borrador antes'
        using errcode = 'P0001';
    end if;
  end if;

  v_old := v_quote.amount_net;
  update public.quotes set amount_net = p_amount_net where id = p_quote_id returning * into v_quote;
  if v_comm.id is not null then
    update public.commissions set base_amount = p_amount_net,
           commission_amount = round(p_amount_net * rate, 2)
    where id = v_comm.id;
    if v_comm.settlement_id is not null then
      perform private.recompute_settlement(v_comm.settlement_id);
    end if;
  end if;

  select * into v_lead from public.leads where id = v_quote.lead_id;
  perform private.add_lead_event(v_lead, 'presupuesto_modificado', null, null, trim(p_reason), null,
    jsonb_build_object('quote_id', v_quote.id, 'from', v_old, 'to', p_amount_net));
  perform private.audit('quote.amount_update', 'quote', v_quote.id::text, v_quote.company_id,
    jsonb_build_object('amount_net', v_old),
    jsonb_build_object('amount_net', p_amount_net, 'reason', trim(p_reason)));
  return v_quote;
end $$;

create or replace function public.commission_void(p_commission_id uuid, p_reason text)
returns public.commissions
language plpgsql security definer set search_path = '' as $$
declare v_comm public.commissions; v_status public.settlement_status; v_settlement uuid;
begin
  if not private.is_agency_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Indica el motivo de la anulación' using errcode = 'P0001';
  end if;
  select * into v_comm from public.commissions where id = p_commission_id for update;
  if not found then raise exception 'Comisión no encontrada' using errcode = 'P0002'; end if;
  if v_comm.voided_at is not null then raise exception 'Ya está anulada' using errcode = 'P0001'; end if;
  v_settlement := v_comm.settlement_id;
  if v_settlement is not null then
    select s.status into v_status from public.settlements s where s.id = v_settlement;
    if v_status not in ('borrador', 'en_disputa') then
      raise exception 'La comisión está en una liquidación enviada; devuélvela a borrador antes'
        using errcode = 'P0001';
    end if;
  end if;
  update public.commissions set voided_at = now(), void_reason = trim(p_reason),
         voided_by = (select auth.uid()), settlement_id = null
  where id = p_commission_id returning * into v_comm;
  if v_settlement is not null then perform private.recompute_settlement(v_settlement); end if;
  perform private.audit('commission.void', 'commission', v_comm.id::text, v_comm.company_id,
    null, jsonb_build_object('reason', trim(p_reason)));
  return v_comm;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: liquidaciones
-- Incluye todas las comisiones no anuladas y no liquidadas con aceptación hasta
-- el último día del periodo (también las registradas con retraso de meses anteriores).
-- -----------------------------------------------------------------------------
create or replace function public.settlement_generate(p_company_id uuid, p_period date)
returns public.settlements
language plpgsql security definer set search_path = '' as $$
declare
  v_start date := date_trunc('month', p_period)::date;
  v_end   date := (date_trunc('month', p_period) + interval '1 month - 1 day')::date;
  v_s     public.settlements;
begin
  if not (private.is_trusted() or private.is_agency_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_end >= private.today_madrid() then
    raise exception 'Solo se liquidan meses cerrados' using errcode = 'P0001';
  end if;

  select * into v_s from public.settlements
  where company_id = p_company_id and period_start = v_start for update;

  if found and v_s.status <> 'borrador' then
    raise exception 'La liquidación de ese mes ya no está en borrador' using errcode = 'P0001';
  end if;

  if not found then
    if not exists (
      select 1 from public.commissions c
      where c.company_id = p_company_id and c.settlement_id is null
        and c.voided_at is null and c.accepted_on <= v_end
    ) then
      return null;  -- nada que liquidar
    end if;
    insert into public.settlements (company_id, period_start, period_end, created_by)
    values (p_company_id, v_start, v_end, (select auth.uid()))
    returning * into v_s;
  end if;

  update public.commissions c set settlement_id = v_s.id
  where c.company_id = p_company_id and c.settlement_id is null
    and c.voided_at is null and c.accepted_on <= v_end;

  perform private.recompute_settlement(v_s.id);
  update public.settlements set generated_at = now(), pdf_path = null
  where id = v_s.id returning * into v_s;

  perform private.enqueue_job('render_settlement_pdf', jsonb_build_object('settlement_id', v_s.id),
                              'render_settlement_pdf:' || v_s.id || ':' || extract(epoch from now())::bigint);
  return v_s;
end $$;

create or replace function public.settlement_generate_all(p_period date)
returns int language plpgsql security definer set search_path = '' as $$
declare v_company uuid; v_n int := 0; v_s public.settlements;
begin
  if not (private.is_trusted() or private.is_agency_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  for v_company in
    select distinct c.company_id from public.commissions c
    where c.settlement_id is null and c.voided_at is null
      and c.accepted_on <= (date_trunc('month', p_period) + interval '1 month - 1 day')::date
  loop
    v_s := public.settlement_generate(v_company, p_period);
    if v_s.id is not null then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

-- Cambios de estado hechos por la agencia.
create or replace function public.settlement_set_status(
  p_settlement_id uuid, p_to public.settlement_status, p_invoice_number text default null
) returns public.settlements
language plpgsql security definer set search_path = '' as $$
declare v_s public.settlements; v_from public.settlement_status;
begin
  if not private.is_agency_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_s from public.settlements where id = p_settlement_id for update;
  if not found then raise exception 'Liquidación no encontrada' using errcode = 'P0002'; end if;
  v_from := v_s.status;

  if not (
       (v_from = 'borrador'   and p_to = 'enviada')
    or (v_from = 'enviada'    and p_to in ('borrador', 'conforme', 'en_disputa', 'facturada'))
    or (v_from = 'en_disputa' and p_to in ('borrador', 'enviada'))
    or (v_from = 'conforme'   and p_to = 'facturada')
    or (v_from = 'facturada'  and p_to = 'pagada')
  ) then
    raise exception 'Cambio de estado no permitido: % → %', v_from, p_to using errcode = 'P0001';
  end if;
  if p_to = 'enviada' and v_s.pdf_path is null then
    raise exception 'El PDF de la liquidación aún no está generado' using errcode = 'P0001';
  end if;
  if p_to = 'facturada' and nullif(trim(coalesce(p_invoice_number, v_s.invoice_number)), '') is null then
    raise exception 'Anota el número de la factura emitida' using errcode = 'P0001';
  end if;

  update public.settlements set
    status         = p_to,
    sent_at        = case when p_to = 'enviada' then now() else sent_at end,
    confirmed_at   = case when p_to = 'conforme' then now() else confirmed_at end,
    confirmed_by   = case when p_to = 'conforme' then (select auth.uid()) else confirmed_by end,
    invoice_number = coalesce(nullif(trim(p_invoice_number), ''), invoice_number),
    invoiced_at    = case when p_to = 'facturada' then now() else invoiced_at end,
    paid_at        = case when p_to = 'pagada' then now() else paid_at end
  where id = p_settlement_id returning * into v_s;

  if p_to = 'enviada' then
    perform private.enqueue_job('notify_settlement_sent', jsonb_build_object('settlement_id', v_s.id),
      'notify_settlement_sent:' || v_s.id || ':' || extract(epoch from now())::bigint);
  end if;
  perform private.audit('settlement.status', 'settlement', v_s.id::text, v_s.company_id,
    jsonb_build_object('status', v_from), jsonb_build_object('status', p_to, 'invoice_number', v_s.invoice_number));
  return v_s;
end $$;

-- Respuesta del reformista (titular de la empresa): «Conforme» o «Tengo una duda».
create or replace function public.settlement_respond(p_settlement_id uuid, p_agree boolean, p_comment text default null)
returns public.settlements
language plpgsql security definer set search_path = '' as $$
declare v_s public.settlements;
begin
  select * into v_s from public.settlements where id = p_settlement_id for update;
  if not found or not private.is_company_owner(v_s.company_id) then
    raise exception 'Liquidación no encontrada' using errcode = 'P0002';
  end if;
  if v_s.status <> 'enviada' then
    raise exception 'Esta liquidación no está pendiente de revisión' using errcode = 'P0001';
  end if;
  if not p_agree and nullif(trim(p_comment), '') is null then
    raise exception 'Cuéntanos tu duda en el comentario' using errcode = 'P0001';
  end if;
  update public.settlements set
    status          = case when p_agree then 'conforme' else 'en_disputa' end::public.settlement_status,
    confirmed_at    = case when p_agree then now() end,
    confirmed_by    = case when p_agree then (select auth.uid()) end,
    disputed_at     = case when p_agree then disputed_at else now() end,
    dispute_comment = case when p_agree then dispute_comment else trim(p_comment) end
  where id = p_settlement_id returning * into v_s;
  perform private.audit('settlement.respond', 'settlement', v_s.id::text, v_s.company_id, null,
    jsonb_build_object('agree', p_agree, 'comment', nullif(trim(p_comment), '')));
  if not p_agree then
    perform private.enqueue_job('notify_settlement_dispute', jsonb_build_object('settlement_id', v_s.id));
  end if;
  return v_s;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: verificación cruzada
-- -----------------------------------------------------------------------------
create or replace function public.verification_generate_sample(
  p_from date, p_to date, p_pct numeric default null, p_company_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_pct numeric; v_sample uuid;
begin
  if not private.is_agency_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_pct := coalesce(p_pct, (select verification_sample_pct from public.agency_settings));
  if v_pct <= 0 or v_pct > 100 or p_from > p_to then
    raise exception 'Parámetros no válidos' using errcode = '22023';
  end if;

  insert into public.verification_samples (created_by, company_id, period_from, period_to, sample_pct)
  values ((select auth.uid()), p_company_id, p_from, p_to, v_pct)
  returning id into v_sample;

  insert into public.verification_checks (sample_id, lead_id, company_id, status_at_sampling)
  select v_sample, c.id, c.company_id, c.status
  from (
    select l.id, l.company_id, l.status,
           row_number() over (partition by l.company_id order by random()) as rn,
           count(*)     over (partition by l.company_id)                   as n
    from public.leads l
    where not l.is_duplicate
      and l.anonymized_at is null
      and l.phone_e164 is not null
      and (p_company_id is null or l.company_id = p_company_id)
      and private.to_madrid_date(l.attribution_starts_at) between p_from and p_to
      and (
        l.status in ('rechazado', 'no_contesta')
        or (l.status in ('nuevo', 'contactado', 'visita_programada', 'presupuesto_enviado')
            and (l.escalated_at is not null or l.last_status_change_at < now() - interval '30 days'))
      )
      -- no volver a llamar a quien ya se llamó en los últimos 6 meses
      and not exists (
        select 1 from public.verification_checks vc
        where vc.lead_id = l.id and vc.created_at > now() - interval '6 months'
      )
  ) c
  where c.rn <= ceil(c.n * v_pct / 100.0);

  return v_sample;
end $$;

create or replace function public.verification_record(
  p_check_id uuid, p_result public.verification_result, p_note text default null,
  p_discrepancy boolean default null
) returns public.verification_checks
language plpgsql security definer set search_path = '' as $$
declare v_check public.verification_checks; v_has_accepted boolean;
begin
  if not private.is_agency_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_check from public.verification_checks where id = p_check_id for update;
  if not found then raise exception 'Verificación no encontrada' using errcode = 'P0002'; end if;
  select exists (select 1 from public.quotes q where q.lead_id = v_check.lead_id and q.status = 'aceptado')
    into v_has_accepted;
  update public.verification_checks set
    result = p_result, note = nullif(trim(p_note), ''), called_by = (select auth.uid()), called_at = now(),
    discrepancy = coalesce(p_discrepancy, p_result = 'confirma_contrato' and not v_has_accepted)
  where id = p_check_id returning * into v_check;
  return v_check;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: protección de datos (supresión / anonimización)
-- Conserva importes, fechas y comisiones; elimina datos del particular.
-- Los archivos de Storage se borran con un trabajo en segundo plano.
-- -----------------------------------------------------------------------------
create or replace function public.lead_anonymize(p_lead_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_lead public.leads; v_paths text[];
begin
  if not (private.is_trusted() or private.is_agency_admin()) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then raise exception 'Lead no encontrado' using errcode = 'P0002'; end if;
  if v_lead.anonymized_at is not null then return; end if;

  perform set_config('app.anonymizing', 'on', true);

  update public.leads set
    full_name = 'Anonimizado', phone_e164 = null, phone_raw = null, email = null,
    municipality = null, postal_code = null, form_answers = '[]', raw_payload = null,
    status_note = null, anonymized_at = now()
  where id = p_lead_id returning * into v_lead;

  select array_agg(q.file_path) into v_paths
  from public.quotes q where q.lead_id = p_lead_id and q.file_path is not null;

  update public.quotes set notes = null, file_name = null, file_path = null,
         file_purged_at = case when file_path is not null then now() else file_purged_at end
  where lead_id = p_lead_id;

  update public.lead_events set note = null, metadata = metadata - 'phone' - 'email' - 'full_name'
  where lead_id = p_lead_id;
  update public.verification_checks set note = null where lead_id = p_lead_id;
  update public.notifications set recipient = '[anonimizado]' where lead_id = p_lead_id;

  perform set_config('app.anonymizing', 'off', true);

  if v_paths is not null then
    perform private.enqueue_job('storage_delete',
      jsonb_build_object('bucket', 'presupuestos', 'paths', to_jsonb(v_paths)));
  end if;
  perform private.add_lead_event(v_lead, 'anonimizado', null, null, nullif(trim(p_reason), ''));
  perform private.audit('lead.anonymize', 'lead', v_lead.id::text, v_lead.company_id, null,
                        jsonb_build_object('reason', nullif(trim(p_reason), '')));
end $$;

-- Leads que la política de conservación debe anonimizar (sin presupuesto aceptado).
create or replace function public.retention_candidates(p_limit int default 500)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select l.id
  from public.leads l
  join public.company_settings cs on cs.company_id = l.company_id
  where private.is_trusted()
    and l.anonymized_at is null
    and l.received_at < now() - make_interval(months => cs.retention_months)
    and not exists (select 1 from public.quotes q where q.lead_id = l.id and q.status = 'aceptado')
  order by l.received_at
  limit p_limit;
$$;

-- -----------------------------------------------------------------------------
-- Cola de trabajos (solo servidor)
-- -----------------------------------------------------------------------------
create or replace function public.jobs_claim(p_limit int default 20)
returns setof public.jobs language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_trusted() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
  update public.jobs j set status = 'procesando', locked_at = now(), attempts = j.attempts + 1
  where j.id in (
    select x.id from public.jobs x
    where (x.status = 'pendiente' and x.run_after <= now())
       or (x.status = 'procesando' and x.locked_at < now() - interval '10 minutes')
    order by x.run_after
    limit p_limit
    for update skip locked
  )
  returning j.*;
end $$;

create or replace function public.jobs_finish(p_job_id bigint, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_trusted() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if p_error is null then
    update public.jobs set status = 'hecho', finished_at = now(), last_error = null where id = p_job_id;
  else
    update public.jobs set
      status     = case when attempts >= max_attempts then 'fallido' else 'pendiente' end::public.job_status,
      last_error = left(p_error, 2000),
      locked_at  = null,
      run_after  = now() + least(power(2, attempts) * interval '1 minute', interval '6 hours')
    where id = p_job_id;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Permisos de ejecución
-- -----------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon;
grant usage on schema private to authenticated, service_role;
grant execute on function
  private.is_agency_admin(), private.is_company_member(uuid), private.is_company_owner(uuid),
  private.has_company_access(uuid), private.shares_company_with(uuid)
to authenticated, service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.ingest_lead(jsonb),
  public.lead_change_status(uuid, public.lead_status, public.discard_reason, public.rejection_reason, text),
  public.lead_add_note(uuid, text),
  public.quote_create(uuid, numeric, date, text, text),
  public.quote_attach_file(uuid, text, text, text, int),
  public.quote_accept(uuid, date, numeric, text, text, text, int),
  public.quote_reject(uuid, text),
  public.quote_update_amount(uuid, numeric, text),
  public.commission_void(uuid, text),
  public.settlement_generate(uuid, date),
  public.settlement_generate_all(date),
  public.settlement_set_status(uuid, public.settlement_status, text),
  public.settlement_respond(uuid, boolean, text),
  public.verification_generate_sample(date, date, numeric, uuid),
  public.verification_record(uuid, public.verification_result, text, boolean),
  public.lead_anonymize(uuid, text)
to authenticated;
grant execute on all functions in schema public to service_role;
