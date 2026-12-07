-- =============================================================================
-- Migración 0800: «Campaña» en cada lead
--
-- Cada lead guarda en `campaign` el nombre de la campaña de la que viene, para
-- verlo, filtrarlo y agruparlo en el panel. Se decide así, por orden:
--   1. Lo que diga la agencia a mano para ese lead (campaign_manual = true).
--   2. El nombre de campaña que manda Meta (campaign_name), si lo manda.
--   3. La campaña asignada al formulario en la pantalla «Conexión con Meta».
--   4. El nombre del formulario de Meta (cada campaña suele tener el suyo).
--   5. Si no hay nada: null, que el panel muestra como «Sin campaña».
-- No se borra ni se modifica ningún otro dato de los leads existentes.
-- =============================================================================

alter table public.leads
  add column campaign text,
  add column campaign_manual boolean not null default false;

alter table public.lead_connection_forms
  add column campaign_label text;

create index leads_company_campaign_idx on public.leads (company_id, campaign);
create index leads_campaign_idx on public.leads (campaign);

-- Campaña automática de un lead (pasos 2 a 4).
create or replace function private.lead_auto_campaign(
  p_campaign_name text, p_connection_id uuid, p_form_id text, p_form_name text
) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(btrim(p_campaign_name), ''),
    (select coalesce(nullif(btrim(f.campaign_label), ''), nullif(btrim(f.name), ''))
       from public.lead_connection_forms f
      where f.connection_id = p_connection_id and f.external_form_id = p_form_id),
    nullif(btrim(p_form_name), '')
  );
$$;

-- Al crear un lead (Meta, CSV o alta manual) se calcula su campaña si no viene puesta.
create or replace function private.set_lead_campaign()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if nullif(btrim(new.campaign), '') is null then
      new.campaign := private.lead_auto_campaign(new.campaign_name, new.connection_id, new.external_form_id, new.form_name);
      new.campaign_manual := false;
    else
      new.campaign := btrim(new.campaign);
    end if;
  elsif not new.campaign_manual
        and (new.campaign_name is distinct from old.campaign_name or new.form_name is distinct from old.form_name) then
    new.campaign := private.lead_auto_campaign(new.campaign_name, new.connection_id, new.external_form_id, new.form_name);
  end if;
  return new;
end $$;

create trigger set_lead_campaign
  before insert or update of campaign_name, form_name on public.leads
  for each row execute function private.set_lead_campaign();

-- Si la agencia cambia la campaña (o el nombre) de un formulario, se actualizan
-- sus leads, salvo los que tienen campaña de Meta o puesta a mano.
create or replace function private.propagate_form_campaign()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.leads l
     set campaign = private.lead_auto_campaign(l.campaign_name, l.connection_id, l.external_form_id, l.form_name)
   where l.connection_id = new.connection_id
     and l.external_form_id = new.external_form_id
     and not l.campaign_manual
     and nullif(btrim(l.campaign_name), '') is null;
  return new;
end $$;

create trigger propagate_form_campaign
  after update of campaign_label, name on public.lead_connection_forms
  for each row
  when (old.campaign_label is distinct from new.campaign_label or old.name is distinct from new.name)
  execute function private.propagate_form_campaign();

-- La agencia puede cambiar la campaña de un formulario desde el panel.
grant update (campaign_label) on public.lead_connection_forms to authenticated;

-- Campaña de un lead puesta a mano por la agencia. Vacío = volver a la automática.
create or replace function public.lead_set_campaign(p_lead_id uuid, p_campaign text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads;
  v_new text := nullif(btrim(coalesce(p_campaign, '')), '');
begin
  if not private.is_agency_admin() then
    raise exception 'Solo la agencia puede cambiar la campaña' using errcode = '42501';
  end if;
  if v_new is not null and length(v_new) > 120 then
    raise exception 'El nombre de la campaña es demasiado largo (máximo 120 caracteres)' using errcode = '22023';
  end if;
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then
    raise exception 'Lead no encontrado' using errcode = 'P0002';
  end if;

  update public.leads
     set campaign = coalesce(v_new, private.lead_auto_campaign(campaign_name, connection_id, external_form_id, form_name)),
         campaign_manual = v_new is not null
   where id = p_lead_id
  returning campaign into v_new;

  perform private.audit('lead.campaign', 'lead', p_lead_id::text, v_lead.company_id,
                        jsonb_build_object('campaign', v_lead.campaign), jsonb_build_object('campaign', v_new));
  return v_new;
end $$;

revoke execute on function public.lead_set_campaign(uuid, text) from public, anon;
grant execute on function public.lead_set_campaign(uuid, text) to authenticated;
revoke execute on function private.lead_auto_campaign(text, uuid, text, text) from public, anon, authenticated;

-- Resumen de leads por campaña (agencia ve todo; un reformista solo lo suyo, por RLS).
create or replace function public.campaign_summary(p_company_id uuid default null, p_since timestamptz default null)
returns table (campaign text, company_id uuid, total bigint, abiertos bigint, aceptados bigint, ultimo timestamptz)
language sql stable security invoker set search_path = '' as $$
  select l.campaign, l.company_id,
         count(*) filter (where not l.is_duplicate),
         count(*) filter (where not l.is_duplicate and l.status in ('nuevo', 'contactado', 'visita_programada', 'presupuesto_enviado')),
         count(*) filter (where not l.is_duplicate and l.status = 'aceptado'),
         max(l.received_at)
    from public.leads l
   where (p_company_id is null or l.company_id = p_company_id)
     and (p_since is null or l.received_at >= p_since)
   group by l.campaign, l.company_id
   order by max(l.received_at) desc;
$$;

revoke execute on function public.campaign_summary(uuid, timestamptz) from public, anon;
grant execute on function public.campaign_summary(uuid, timestamptz) to authenticated;

-- Leads que ya existían: se les calcula la campaña con las mismas reglas.
-- Solo se rellena la columna nueva; no se toca ningún otro dato.
update public.leads l
   set campaign = private.lead_auto_campaign(l.campaign_name, l.connection_id, l.external_form_id, l.form_name)
 where l.campaign is null;

grant all on function public.lead_set_campaign(uuid, text) to service_role;
grant all on function public.campaign_summary(uuid, timestamptz) to service_role;
