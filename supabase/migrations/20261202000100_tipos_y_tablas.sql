-- =============================================================================
-- Construye Digital · Plataforma de leads y comisiones
-- Migración 0100: tipos y tablas
-- BORRADOR PARA REVISIÓN (Fase 0). No se aplica hasta el visto bueno.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Esquema privado: funciones auxiliares que NO se exponen por la API REST.
create schema if not exists private;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.agency_role       as enum ('agency_admin');
create type public.member_role       as enum ('company_owner', 'company_member');
create type public.company_status    as enum ('activa', 'pausada', 'baja');

create type public.lead_status as enum (
  'nuevo', 'contactado', 'visita_programada', 'presupuesto_enviado',
  'aceptado', 'rechazado', 'no_contesta', 'descartado'
);
create type public.discard_reason as enum (
  'ya_era_cliente', 'spam_o_datos_falsos', 'fuera_de_zona', 'no_es_su_servicio', 'otro'
);
-- Propuesta (pendiente de confirmar): motivos de «rechazado».
create type public.rejection_reason as enum (
  'precio', 'eligio_otra_empresa', 'pospone_o_no_hace_obra', 'plazos', 'otro'
);

-- source = por dónde entró; provider = plataforma de origen (para futuras fuentes).
create type public.lead_source   as enum ('meta_webhook', 'meta_sync', 'csv_import', 'manual');
create type public.lead_provider as enum ('meta');  -- futuro: 'google_ads', 'web'...

create type public.connection_status as enum (
  'pendiente', 'activa', 'error', 'token_caducado', 'desconectada'
);
create type public.quote_status      as enum ('enviado', 'aceptado', 'rechazado');
create type public.settlement_status as enum (
  'borrador', 'enviada', 'conforme', 'facturada', 'pagada', 'en_disputa'
);
create type public.verification_result as enum (
  'confirma_contrato', 'no_contrato', 'no_contesta', 'otro'
);
create type public.lead_event_type as enum (
  'creado', 'cambio_estado', 'nota', 'presupuesto_creado', 'presupuesto_aceptado',
  'presupuesto_rechazado', 'presupuesto_modificado', 'duplicado_detectado',
  'contacto_repetido', 'aviso_enviado', 'recordatorio', 'correccion_admin',
  'anonimizado'
);
create type public.actor_kind as enum ('sistema', 'empresa', 'agencia');
create type public.job_status as enum ('pendiente', 'procesando', 'hecho', 'fallido');

-- -----------------------------------------------------------------------------
-- Usuarios y agencia
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.agency_members (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  role        public.agency_role not null default 'agency_admin',
  created_at  timestamptz not null default now()
);

-- Fila única con los datos de la agencia y los valores por defecto.
create table public.agency_settings (
  id                                   boolean primary key default true check (id),
  legal_name                           text,
  trade_name                           text not null default 'Construye Digital',
  tax_id                               text,
  address                              text,
  email                                text,
  phone                                text,
  logo_path                            text,  -- Storage, bucket «marca»
  default_commission_rate              numeric(5,4) not null default 0.05
                                         check (default_commission_rate >= 0 and default_commission_rate < 1),
  default_attribution_window_months    int not null default 12 check (default_attribution_window_months between 1 and 60),
  default_status_update_deadline_days  int not null default 3  check (default_status_update_deadline_days between 1 and 60),
  default_escalation_days              int not null default 3  check (default_escalation_days between 1 and 60),
  default_quote_followup_days          int not null default 15 check (default_quote_followup_days between 1 and 120),
  default_known_contact_window_hours   int not null default 48 check (default_known_contact_window_hours between 1 and 720),
  default_retention_months             int not null default 24 check (default_retention_months between 6 and 120),
  verification_sample_pct              numeric(5,2) not null default 10 check (verification_sample_pct > 0 and verification_sample_pct <= 100),
  weekly_digest_emails                 text[] not null default '{}',
  updated_at                           timestamptz not null default now()
);
insert into public.agency_settings (id) values (true);

-- -----------------------------------------------------------------------------
-- Empresas cliente
-- -----------------------------------------------------------------------------
create table public.companies (
  id               uuid primary key default gen_random_uuid(),
  trade_name       text not null check (length(trim(trade_name)) > 0),
  legal_name       text,
  tax_id           text,                   -- CIF / NIF
  contact_name     text,
  contact_phone    text,
  notify_emails    text[] not null default '{}',
  notify_whatsapp  text,                   -- E.164, para botón/aviso futuro
  service_area     text,                   -- zona de trabajo (texto libre)
  status           public.company_status not null default 'activa',
  joined_on        date not null default (now() at time zone 'Europe/Madrid')::date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Ajustes por empresa. Se crean automáticamente con los valores por defecto.
create table public.company_settings (
  company_id                    uuid primary key references public.companies (id) on delete cascade,
  commission_rate               numeric(5,4) not null check (commission_rate >= 0 and commission_rate < 1),
  attribution_window_months     int not null check (attribution_window_months between 1 and 60),
  status_update_deadline_days   int not null check (status_update_deadline_days between 1 and 60),
  escalation_days               int not null check (escalation_days between 1 and 60),
  quote_followup_days           int not null check (quote_followup_days between 1 and 120),
  known_contact_window_hours    int not null check (known_contact_window_hours between 1 and 720),
  retention_months              int not null check (retention_months between 6 and 120),
  updated_at                    timestamptz not null default now()
);

create table public.company_members (
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.member_role not null default 'company_member',
  invited_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_members_user_idx on public.company_members (user_id);

-- -----------------------------------------------------------------------------
-- Conexiones con fuentes de leads (genérico; hoy solo Meta)
-- -----------------------------------------------------------------------------
create table public.lead_connections (
  id                      uuid primary key default gen_random_uuid(),
  company_id              uuid not null references public.companies (id) on delete restrict,
  provider                public.lead_provider not null,
  external_account_id     text not null,        -- Meta: page_id
  external_account_name   text,                 -- Meta: nombre de la página
  status                  public.connection_status not null default 'pendiente',
  -- Token cifrado con AES-256-GCM en el servidor (clave en variable de entorno).
  -- Columna sin permiso de lectura para usuarios: ver migración de RLS.
  credentials_ciphertext  text,
  credentials_hint        text,                 -- p. ej. «…a1B2», para identificarlo
  credentials_expires_at  timestamptz,          -- null = no caduca
  last_checked_at         timestamptz,
  last_sync_at            timestamptz,
  last_lead_at            timestamptz,
  last_error              text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (provider, external_account_id)        -- una página pertenece a una sola empresa
);
create index lead_connections_company_idx on public.lead_connections (company_id);

create table public.lead_connection_forms (
  id                uuid primary key default gen_random_uuid(),
  connection_id     uuid not null references public.lead_connections (id) on delete cascade,
  company_id        uuid not null references public.companies (id) on delete restrict,
  external_form_id  text not null,
  name              text,
  is_active         boolean not null default true,
  auto_detected     boolean not null default false,  -- apareció un lead de un formulario no registrado
  last_sync_at      timestamptz,
  created_at        timestamptz not null default now(),
  unique (connection_id, external_form_id)
);
create index lead_connection_forms_company_idx on public.lead_connection_forms (company_id);

-- -----------------------------------------------------------------------------
-- Leads
-- -----------------------------------------------------------------------------
create table public.leads (
  id                          uuid primary key default gen_random_uuid(),
  company_id                  uuid not null references public.companies (id) on delete restrict,
  connection_id               uuid references public.lead_connections (id) on delete set null,
  source                      public.lead_source not null,
  provider                    public.lead_provider,        -- null en altas manuales sin origen
  external_id                 text,                        -- Meta: leadgen_id
  external_created_at         timestamptz,                 -- Meta: created_time (prueba de origen)
  external_page_id            text,
  external_form_id            text,
  form_name                   text,
  campaign_id                 text,
  campaign_name               text,
  adset_id                    text,
  adset_name                  text,
  ad_id                       text,
  ad_name                     text,
  platform                    text,                        -- fb / ig
  is_organic                  boolean,
  received_at                 timestamptz not null default now(),  -- llegada a NUESTRA base de datos

  -- Datos del particular (se anonimizan según la política de conservación)
  full_name                   text,
  phone_e164                  text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  phone_raw                   text,
  email                       text check (email is null or email = lower(email)),
  municipality                text,
  postal_code                 text,
  form_answers                jsonb not null default '[]',  -- [{ "pregunta": "...", "respuesta": "..." }]
  raw_payload                 jsonb,

  -- Estado
  status                      public.lead_status not null default 'nuevo',
  discard_reason              public.discard_reason,
  rejection_reason            public.rejection_reason,
  status_note                 text,
  last_status_change_at       timestamptz not null default now(),
  first_response_at           timestamptz,   -- primera vez que sale de «nuevo» (métrica «<24 h»)
  reminder_sent_at            timestamptz,
  escalated_at                timestamptz,

  -- Atribución (copiada al crear el lead para que un cambio futuro no altere lo pasado)
  attribution_window_months   int not null,
  attribution_starts_at       timestamptz not null,   -- fecha de Meta si existe; si no, llegada
  attribution_ends_at         timestamptz not null,

  -- Duplicados
  is_duplicate                boolean not null default false,
  duplicate_of_lead_id        uuid references public.leads (id),

  anonymized_at               timestamptz,
  created_by                  uuid references public.profiles (id) on delete set null,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),

  unique (provider, external_id),   -- idempotencia: Meta puede reenviar el mismo lead
  constraint leads_discard_reason_chk   check (status <> 'descartado' or discard_reason is not null),
  constraint leads_rejection_reason_chk check (status <> 'rechazado'  or rejection_reason is not null),
  constraint leads_duplicate_chk        check (is_duplicate = (duplicate_of_lead_id is not null))
);
create index leads_company_status_idx   on public.leads (company_id, status);
create index leads_company_received_idx on public.leads (company_id, received_at desc);
create index leads_company_phone_idx    on public.leads (company_id, phone_e164) where phone_e164 is not null;
create index leads_company_email_idx    on public.leads (company_id, email) where email is not null;
create index leads_duplicate_of_idx     on public.leads (duplicate_of_lead_id) where duplicate_of_lead_id is not null;
create index leads_stale_idx            on public.leads (last_status_change_at)
  where status in ('nuevo', 'contactado', 'visita_programada', 'presupuesto_enviado') and not is_duplicate;

-- Historial inmutable (solo inserción; ver trigger en la migración de funciones).
create table public.lead_events (
  id           bigint generated always as identity primary key,
  lead_id      uuid not null references public.leads (id) on delete restrict,
  company_id   uuid not null references public.companies (id) on delete restrict,
  event_type   public.lead_event_type not null,
  actor_id     uuid references public.profiles (id),
  actor_kind   public.actor_kind not null,
  from_status  public.lead_status,
  to_status    public.lead_status,
  reason       text,
  note         text,
  metadata     jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index lead_events_lead_idx    on public.lead_events (lead_id, created_at);
create index lead_events_company_idx on public.lead_events (company_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Recepción de webhooks y cola de trabajos (solo servidor)
-- -----------------------------------------------------------------------------
create table public.inbound_webhook_events (
  id               bigint generated always as identity primary key,
  provider         public.lead_provider not null,
  received_at      timestamptz not null default now(),
  signature_valid  boolean not null,
  payload          jsonb not null,
  processed_at     timestamptz,
  error            text
);
create index inbound_webhook_events_pending_idx on public.inbound_webhook_events (received_at) where processed_at is null;

create table public.jobs (
  id            bigint generated always as identity primary key,
  kind          text not null,           -- 'meta_fetch_lead', 'notify_new_lead', 'render_settlement_pdf'...
  payload       jsonb not null default '{}',
  dedupe_key    text unique,             -- evita encolar dos veces lo mismo
  status        public.job_status not null default 'pendiente',
  attempts      int not null default 0,
  max_attempts  int not null default 8,
  run_after     timestamptz not null default now(),
  locked_at     timestamptz,
  last_error    text,
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index jobs_ready_idx on public.jobs (run_after) where status = 'pendiente';

-- -----------------------------------------------------------------------------
-- Dinero: presupuestos, comisiones, liquidaciones
-- -----------------------------------------------------------------------------
create table public.quotes (
  id              uuid primary key default gen_random_uuid(),
  lead_id         uuid not null references public.leads (id) on delete restrict,
  company_id      uuid not null references public.companies (id) on delete restrict,
  label           text not null default 'Presupuesto',   -- «Inicial», «Ampliación baño»...
  amount_net      numeric(12,2) not null check (amount_net > 0),   -- sin IVA
  sent_on         date not null,
  status          public.quote_status not null default 'enviado',
  accepted_on     date,
  rejected_on     date,
  file_path       text,          -- Storage privado: {company_id}/{lead_id}/{quote_id}/{archivo}
  file_name       text,
  file_mime       text,
  file_size       int,
  file_purged_at  timestamptz,   -- archivo eliminado por supresión/conservación
  notes           text,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint quotes_accepted_chk check (
    status <> 'aceptado'
    or (accepted_on is not null and (file_path is not null or file_purged_at is not null))
  )
);
create index quotes_lead_idx    on public.quotes (lead_id);
create index quotes_company_idx on public.quotes (company_id, status);

create table public.settlements (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies (id) on delete restrict,
  period_start         date not null,    -- día 1 del mes
  period_end           date not null,    -- último día del mes
  status               public.settlement_status not null default 'borrador',
  line_count           int not null default 0,
  total_base           numeric(12,2) not null default 0,
  total_commission     numeric(12,2) not null default 0,
  pdf_path             text,
  generated_at         timestamptz not null default now(),
  sent_at              timestamptz,
  confirmed_at         timestamptz,
  confirmed_by         uuid references public.profiles (id) on delete set null,
  disputed_at          timestamptz,
  dispute_comment      text,
  invoice_number       text,             -- nº de la factura emitida fuera de la app
  invoiced_at          timestamptz,
  paid_at              timestamptz,
  internal_notes       text,
  created_by           uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (company_id, period_start),
  check (period_end >= period_start),
  check (status not in ('facturada', 'pagada') or invoice_number is not null)
);

create table public.commissions (
  id                 uuid primary key default gen_random_uuid(),
  quote_id           uuid not null unique references public.quotes (id) on delete restrict,
  lead_id            uuid not null references public.leads (id) on delete restrict,
  company_id         uuid not null references public.companies (id) on delete restrict,
  accepted_on        date not null,
  base_amount        numeric(12,2) not null check (base_amount > 0),
  rate               numeric(5,4) not null check (rate >= 0 and rate < 1),  -- copiado del momento
  commission_amount  numeric(12,2) not null,
  settlement_id      uuid references public.settlements (id) on delete set null,
  voided_at          timestamptz,
  void_reason        text,
  voided_by          uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint commissions_amount_chk check (commission_amount = round(base_amount * rate, 2)),
  constraint commissions_void_chk   check (voided_at is null or void_reason is not null)
);
create index commissions_company_idx    on public.commissions (company_id, accepted_on);
create index commissions_settlement_idx on public.commissions (settlement_id);
create index commissions_unsettled_idx  on public.commissions (company_id) where settlement_id is null and voided_at is null;

-- -----------------------------------------------------------------------------
-- Control: verificación cruzada, avisos, auditoría
-- -----------------------------------------------------------------------------
create table public.verification_samples (
  id            uuid primary key default gen_random_uuid(),
  created_by    uuid references public.profiles (id) on delete set null,
  company_id    uuid references public.companies (id) on delete restrict,  -- null = todas
  period_from   date not null,
  period_to     date not null,
  sample_pct    numeric(5,2) not null,
  params        jsonb not null default '{}',
  created_at    timestamptz not null default now()
);

create table public.verification_checks (
  id           uuid primary key default gen_random_uuid(),
  sample_id    uuid references public.verification_samples (id) on delete cascade,
  lead_id      uuid not null references public.leads (id) on delete restrict,
  company_id   uuid not null references public.companies (id) on delete restrict,
  status_at_sampling public.lead_status not null,
  called_by    uuid references public.profiles (id) on delete set null,
  called_at    timestamptz,
  result       public.verification_result,   -- null = pendiente de llamar
  note         text,
  discrepancy  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (sample_id, lead_id)
);
create index verification_checks_company_idx on public.verification_checks (company_id, discrepancy);

-- Registro de avisos. Sirve también de bandeja de salida para canales futuros (WhatsApp).
create table public.notifications (
  id                   bigint generated always as identity primary key,
  company_id           uuid references public.companies (id) on delete restrict,
  lead_id              uuid references public.leads (id) on delete restrict,
  settlement_id        uuid references public.settlements (id) on delete restrict,
  channel              text not null check (channel in ('email', 'whatsapp')),
  template             text not null,
  recipient            text not null,
  status               text not null default 'pendiente' check (status in ('pendiente', 'enviado', 'fallido', 'omitido')),
  provider_message_id  text,
  error                text,
  created_at           timestamptz not null default now(),
  sent_at              timestamptz
);
create index notifications_lead_idx on public.notifications (lead_id);

create table public.audit_log (
  id           bigint generated always as identity primary key,
  actor_id     uuid,                       -- sin FK: el registro sobrevive al usuario
  actor_kind   public.actor_kind not null,
  action       text not null,              -- 'commission_rate.update', 'lead.view', 'quote.amount_update'...
  entity_type  text not null,
  entity_id    text,
  company_id   uuid,
  before       jsonb,
  after        jsonb,
  ip           inet,
  user_agent   text,
  created_at   timestamptz not null default now()
);
create index audit_log_company_idx on public.audit_log (company_id, created_at desc);
create index audit_log_entity_idx  on public.audit_log (entity_type, entity_id);
