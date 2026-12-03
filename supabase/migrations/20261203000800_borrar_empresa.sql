-- =============================================================================
-- Borrado definitivo de una empresa cliente (solo agencia).
--
-- Pensado para empresas de prueba o clientes que no llegaron a generar dinero:
-- solo se permite si la empresa NO tiene comisiones ni liquidaciones. Si las
-- tiene, hay que darla de baja (estado «baja") para conservar el historial.
--
-- El historial de leads (lead_events) sigue siendo inmutable para todo lo demás:
-- la única excepción es esta función, que activa app.purging_company con el id
-- de la empresa dentro de su propia transacción.
-- =============================================================================

create or replace function private.lead_events_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('app.anonymizing', true) = 'on' then
    return new;
  end if;
  if tg_op = 'DELETE' and current_setting('app.purging_company', true) = old.company_id::text then
    return old;
  end if;
  raise exception 'El historial de un lead no se puede modificar ni borrar'
    using errcode = 'P0001';
end $$;

-- Devuelve las rutas de Storage (bucket «presupuestos») de los archivos de la
-- empresa, para que el servidor los borre después.
create or replace function public.agency_delete_company(p_company_id uuid, p_confirm_name text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_name   text;
  v_leads  int;
  v_quotes int;
  v_files  text[];
begin
  if not private.is_agency_admin() then
    raise exception 'Solo la agencia puede borrar empresas' using errcode = '42501';
  end if;

  select c.trade_name into v_name from public.companies c where c.id = p_company_id for update;
  if not found then
    raise exception 'No se ha encontrado la empresa' using errcode = 'P0002';
  end if;

  if lower(btrim(coalesce(p_confirm_name, ''))) <> lower(btrim(v_name)) then
    raise exception 'El nombre escrito no coincide con el de la empresa' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.commissions where company_id = p_company_id)
     or exists (select 1 from public.settlements where company_id = p_company_id) then
    raise exception 'Esta empresa tiene comisiones o liquidaciones y no se puede borrar. Dala de baja para conservar el historial.'
      using errcode = 'P0001';
  end if;

  select count(*) into v_leads from public.leads where company_id = p_company_id;
  select count(*), coalesce(array_agg(file_path) filter (where file_path is not null), '{}')
    into v_quotes, v_files
    from public.quotes where company_id = p_company_id;

  perform set_config('app.purging_company', p_company_id::text, true);

  delete from public.notifications        where company_id = p_company_id
                                             or lead_id in (select id from public.leads where company_id = p_company_id);
  delete from public.verification_checks  where company_id = p_company_id;
  delete from public.verification_samples where company_id = p_company_id;
  delete from public.quotes               where company_id = p_company_id;
  delete from public.lead_events          where company_id = p_company_id;
  update public.leads set duplicate_of_lead_id = null
   where company_id = p_company_id and duplicate_of_lead_id is not null;
  delete from public.leads                where company_id = p_company_id;
  delete from public.lead_connection_forms where company_id = p_company_id;
  delete from public.lead_connections     where company_id = p_company_id;
  -- company_settings y company_members se borran en cascada.
  delete from public.companies            where id = p_company_id;

  perform set_config('app.purging_company', '', true);

  insert into public.audit_log (actor_id, actor_kind, action, entity_type, entity_id, company_id, before)
  values (auth.uid(), 'agencia', 'company.delete', 'company', p_company_id::text, p_company_id,
          jsonb_build_object('trade_name', v_name, 'leads', v_leads, 'quotes', v_quotes));

  return v_files;
end $$;

revoke all on function public.agency_delete_company(uuid, text) from public, anon;
grant execute on function public.agency_delete_company(uuid, text) to authenticated;
