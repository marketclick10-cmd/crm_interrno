-- =============================================================================
-- Datos de ejemplo SOLO PARA DESARROLLO LOCAL (supabase db reset).
-- Nunca se cargan en producción. Todos los nombres, teléfonos y emails son ficticios.
--
-- Usuarios (entran con código por email; los correos se ven en Mailpit, http://127.0.0.1:54324):
--   agencia@demo.test          → admin de agencia
--   levante@demo.test          → titular de «Reformas Levante (demo)»
--   equipo.levante@demo.test   → empleado de «Reformas Levante (demo)»
--   rios@demo.test             → titular de «Fontanería Ríos (demo)»
--   sierra@demo.test           → titular de «Albañilería Sierra (demo)»
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Usuarios de Auth
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '',
       now(), '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.name),
       now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'agencia@demo.test',        'Agencia Demo'),
  ('a0000000-0000-4000-8000-000000000011'::uuid, 'levante@demo.test',        'Lucía Levante'),
  ('a0000000-0000-4000-8000-000000000012'::uuid, 'equipo.levante@demo.test', 'Pablo Equipo'),
  ('a0000000-0000-4000-8000-000000000021'::uuid, 'rios@demo.test',           'Raúl Ríos'),
  ('a0000000-0000-4000-8000-000000000031'::uuid, 'sierra@demo.test',         'Sara Sierra')
) as u(id, email, name);

insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u where u.email like '%@demo.test';

insert into public.agency_members (user_id) values ('a0000000-0000-4000-8000-000000000001');

update public.agency_settings set
  legal_name = 'Construye Digital (datos de ejemplo)',
  email = 'correo@construyedigital.es';

-- ---------------------------------------------------------------------------
-- Empresas
-- ---------------------------------------------------------------------------
insert into public.companies (id, trade_name, legal_name, tax_id, contact_name, contact_phone,
                              notify_emails, notify_whatsapp, service_area, joined_on) values
  ('c0000000-0000-4000-8000-000000000001', 'Reformas Levante (demo)', 'Reformas Levante Demo S.L.', 'B00000001',
   'Lucía Levante', '+34600000001', '{levante@demo.test}', '+34600000001', 'Valencia y área metropolitana', current_date - 120),
  ('c0000000-0000-4000-8000-000000000002', 'Fontanería Ríos (demo)', 'Raúl Ríos (autónomo, demo)', '00000002X',
   'Raúl Ríos', '+34600000002', '{rios@demo.test}', '+34600000002', 'Madrid sur', current_date - 90),
  ('c0000000-0000-4000-8000-000000000003', 'Albañilería Sierra (demo)', 'Albañilería Sierra Demo S.L.', 'B00000003',
   'Sara Sierra', '+34600000003', '{sierra@demo.test}', '+34600000003', 'Sevilla provincia', current_date - 60);

insert into public.company_members (company_id, user_id, role) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011', 'company_owner'),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000012', 'company_member'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000021', 'company_owner'),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000031', 'company_owner');

-- Fontanería Ríos tiene un 6 % pactado (para ver que el % se copia por comisión).
update public.company_settings set commission_rate = 0.06
where company_id = 'c0000000-0000-4000-8000-000000000002';

-- Conexión de Meta de ejemplo (sin token real).
insert into public.lead_connections (id, company_id, provider, external_account_id, external_account_name, status)
values ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'meta',
        '100000000000001', 'Reformas Levante Demo', 'pendiente');
insert into public.lead_connection_forms (connection_id, company_id, external_form_id, name)
values ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
        '200000000000001', 'Presupuesto reforma integral');

-- ---------------------------------------------------------------------------
-- Leads en todos los estados, creados con las mismas funciones que usa la app
-- ---------------------------------------------------------------------------
create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', p, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_system() returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
$$;

do $$
declare
  -- empresa, titular, prefijo, municipio
  v_companies constant jsonb := '[
    {"id":"c0000000-0000-4000-8000-000000000001","owner":"a0000000-0000-4000-8000-000000000011","n":1,"town":"Valencia","cp":"46001"},
    {"id":"c0000000-0000-4000-8000-000000000002","owner":"a0000000-0000-4000-8000-000000000021","n":2,"town":"Getafe","cp":"28901"},
    {"id":"c0000000-0000-4000-8000-000000000003","owner":"a0000000-0000-4000-8000-000000000031","n":3,"town":"Dos Hermanas","cp":"41701"}
  ]';
  -- escenario: nombre, días desde la llegada, estado final
  v_scenarios constant jsonb := '[
    {"k":"nuevo_hoy",        "name":"Marta Gómez Ruiz",      "days":0,  "work":"Reforma de baño completo"},
    {"k":"nuevo_estancado",  "name":"José Martín Díaz",      "days":6,  "work":"Cambio de bañera por plato de ducha"},
    {"k":"contactado",       "name":"Ana López Fernández",   "days":3,  "work":"Reforma de cocina"},
    {"k":"visita",           "name":"Carlos Sánchez Pérez",  "days":8,  "work":"Reforma integral de piso de 90 m²"},
    {"k":"presupuesto",      "name":"Elena Romero Navarro",  "days":20, "work":"Alicatado de cocina y baño"},
    {"k":"aceptado",         "name":"David Torres Molina",   "days":55, "work":"Reforma de baño"},
    {"k":"aceptado_ampl",    "name":"Laura Jiménez Castro",  "days":70, "work":"Reforma integral"},
    {"k":"rechazado",        "name":"Sergio Moreno Ortega",  "days":30, "work":"Cerramiento de terraza"},
    {"k":"no_contesta",      "name":"Paula Álvarez Rubio",   "days":15, "work":"Pintura de vivienda"},
    {"k":"fuera_zona",       "name":"Javier Ramos Gil",      "days":12, "work":"Reforma de local"},
    {"k":"ya_cliente",       "name":"Cristina Ortiz Serrano","days":1,  "work":"Arreglo de humedades"},
    {"k":"duplicado",        "name":"Marta Gómez",           "days":0,  "work":"Reforma de baño completo"}
  ]';
  c jsonb; s jsonb; i int; v_lead uuid; v_quote public.quotes; v_quote2 public.quotes;
  v_start timestamptz; v_phone text; v_ext text; v_owner uuid; v_path text;
begin
  for c in select * from jsonb_array_elements(v_companies) loop
    v_owner := (c ->> 'owner')::uuid;
    i := 0;
    for s in select * from jsonb_array_elements(v_scenarios) loop
      i := i + 1;
      v_start := now() - make_interval(days => (s ->> 'days')::int) - interval '3 hours';
      -- el duplicado reutiliza el teléfono del primer lead
      v_phone := '+3461' || (c ->> 'n') || lpad(case when s ->> 'k' = 'duplicado' then '1' else i::text end, 6, '0');
      v_ext := '9' || (c ->> 'n') || lpad(i::text, 13, '0');

      perform pg_temp.as_system();
      select lead_id into v_lead from public.ingest_lead(jsonb_build_object(
        'company_id', c ->> 'id',
        'source', case when i % 4 = 0 then 'meta_sync' else 'meta_webhook' end,
        'provider', 'meta',
        'external_id', v_ext,
        'external_created_at', v_start,
        'external_page_id', '100000000000001',
        'external_form_id', '200000000000001',
        'form_name', 'Presupuesto reforma integral',
        'campaign_id', '300000000000001', 'campaign_name', 'Reformas · Leads · Otoño',
        'adset_id', '400000000000001', 'adset_name', 'Propietarios 30-65 · ' || (c ->> 'town'),
        'ad_id', '50000000000000' || (i % 3), 'ad_name', 'Vídeo antes/después ' || (i % 3 + 1),
        'platform', case when i % 3 = 0 then 'ig' else 'fb' end,
        'is_organic', false,
        'full_name', s ->> 'name',
        'phone_e164', v_phone,
        'phone_raw', v_phone,
        'email', translate(lower(split_part(s ->> 'name', ' ', 1)), 'áéíóúüñ', 'aeiouun') || i || '.' || (c ->> 'n') || '@ejemplo.test',
        'municipality', c ->> 'town',
        'postal_code', c ->> 'cp',
        'form_answers', jsonb_build_array(
          jsonb_build_object('pregunta', '¿Qué obra quieres hacer?', 'respuesta', s ->> 'work'),
          jsonb_build_object('pregunta', '¿Cuándo te gustaría empezar?', 'respuesta',
            case when i % 2 = 0 then 'En el próximo mes' else 'En 1-3 meses' end),
          jsonb_build_object('pregunta', 'Presupuesto aproximado', 'respuesta',
            case when i % 3 = 0 then 'Más de 15.000 €' else 'Entre 5.000 y 15.000 €' end)
        ),
        'raw_payload', jsonb_build_object('demo', true)
      ));
      update public.leads set received_at = v_start + interval '1 minute' where id = v_lead;

      perform pg_temp.as_user(v_owner);
      case s ->> 'k'
        when 'contactado' then
          perform public.lead_change_status(v_lead, 'contactado', null, null, 'Llamada hecha, quiere visita la semana que viene');
        when 'visita' then
          perform public.lead_change_status(v_lead, 'contactado');
          perform public.lead_change_status(v_lead, 'visita_programada', null, null, 'Visita el jueves a las 10:00');
        when 'presupuesto' then
          perform public.lead_change_status(v_lead, 'contactado');
          perform public.lead_change_status(v_lead, 'visita_programada');
          perform public.quote_create(v_lead, 7850.00, (v_start + interval '6 days')::date, 'Alicatado cocina y baño');
        when 'aceptado' then
          perform public.lead_change_status(v_lead, 'contactado');
          v_quote := public.quote_create(v_lead, 9400.00, (v_start + interval '7 days')::date, 'Reforma de baño');
          v_path := (c ->> 'id') || '/' || v_lead || '/' || v_quote.id || '/presupuesto-firmado.pdf';
          perform public.quote_accept(v_quote.id, (v_start + interval '15 days')::date, null,
                                      v_path, 'presupuesto-firmado.pdf', 'application/pdf', 1024);
        when 'aceptado_ampl' then
          perform public.lead_change_status(v_lead, 'contactado');
          perform public.lead_change_status(v_lead, 'visita_programada');
          v_quote := public.quote_create(v_lead, 24500.00, (v_start + interval '10 days')::date, 'Reforma integral');
          v_path := (c ->> 'id') || '/' || v_lead || '/' || v_quote.id || '/presupuesto.pdf';
          perform public.quote_accept(v_quote.id, (v_start + interval '20 days')::date, 23900.00,
                                      v_path, 'presupuesto.pdf', 'application/pdf', 2048);
          v_quote2 := public.quote_create(v_lead, 3200.00, (v_start + interval '45 days')::date, 'Ampliación: armarios empotrados');
          v_path := (c ->> 'id') || '/' || v_lead || '/' || v_quote2.id || '/ampliacion.jpg';
          perform public.quote_accept(v_quote2.id, (v_start + interval '50 days')::date, null,
                                      v_path, 'ampliacion.jpg', 'image/jpeg', 4096);
        when 'rechazado' then
          perform public.lead_change_status(v_lead, 'contactado');
          v_quote := public.quote_create(v_lead, 5600.00, (v_start + interval '5 days')::date, 'Cerramiento de aluminio');
          perform public.quote_reject(v_quote.id, 'Le parece caro');
          perform public.lead_change_status(v_lead, 'rechazado', null, 'precio', 'Ha elegido una opción más barata');
        when 'no_contesta' then
          perform public.lead_change_status(v_lead, 'no_contesta', null, null, '3 llamadas sin respuesta');
        when 'fuera_zona' then
          perform public.lead_change_status(v_lead, 'descartado', 'fuera_de_zona', null, 'El local está en otra provincia');
        when 'ya_cliente' then
          perform public.lead_change_status(v_lead, 'descartado', 'ya_era_cliente', null, 'Ya le hicimos la cocina en 2024');
        else
          null;  -- nuevo_hoy, nuevo_estancado, duplicado: se quedan como entran
      end case;
    end loop;
  end loop;
  perform pg_temp.as_system();
end $$;

-- ---------------------------------------------------------------------------
-- Fechas realistas en el historial (solo en desarrollo: se desactiva el
-- bloqueo de inmutabilidad para reescribir las horas de los eventos de ejemplo)
-- ---------------------------------------------------------------------------
alter table public.lead_events disable trigger lead_events_immutable;

with ordered as (
  select e.id, l.attribution_starts_at as start,
         row_number() over (partition by e.lead_id order by e.id) - 1 as n,
         count(*) over (partition by e.lead_id) as total
  from public.lead_events e join public.leads l on l.id = e.lead_id
)
update public.lead_events e set created_at = least(
  o.start + interval '1 minute'
          + (o.n * (greatest(extract(epoch from now() - o.start) - 7200, 0) / greatest(o.total, 1))) * interval '1 second',
  now())
from ordered o where o.id = e.id;

alter table public.lead_events enable trigger lead_events_immutable;

update public.leads l set
  last_status_change_at = coalesce(
    (select max(e.created_at) from public.lead_events e
     where e.lead_id = l.id and e.event_type in ('creado', 'cambio_estado', 'correccion_admin')),
    l.received_at),
  first_response_at = (select min(e.created_at) from public.lead_events e
                       where e.lead_id = l.id and e.event_type = 'cambio_estado');

update public.quotes q set created_at = (q.sent_on::timestamp at time zone 'Europe/Madrid') + interval '10 hours';
update public.commissions c set created_at = (c.accepted_on::timestamp at time zone 'Europe/Madrid') + interval '12 hours';

-- En local no se envían avisos de los datos de ejemplo.
delete from public.jobs;
