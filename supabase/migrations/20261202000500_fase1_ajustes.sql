-- =============================================================================
-- Migración 0500: ajustes de la Fase 1
--   · email en profiles (para listar equipos sin consultar auth.users)
--   · registro de accesos de la agencia a datos de clientes
-- =============================================================================

alter table public.profiles add column email text;

update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), lower(new.email))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

-- Mantener el email sincronizado si cambia en Auth.
create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.sync_user_email();

-- La agencia deja constancia de que ha consultado o exportado datos de un cliente.
create or replace function public.audit_access(
  p_action text, p_entity_type text, p_entity_id text, p_company_id uuid
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_agency_admin() then
    return;  -- solo se registra el acceso de la agencia
  end if;
  if p_action not in ('lead.view', 'lead.export', 'quote.file_view', 'settlement.view', 'leads.export') then
    raise exception 'Acción no válida' using errcode = '22023';
  end if;
  perform private.audit(p_action, p_entity_type, p_entity_id, p_company_id);
end $$;

revoke execute on function public.audit_access(text, text, text, uuid) from public, anon;
grant execute on function public.audit_access(text, text, text, uuid) to authenticated;
