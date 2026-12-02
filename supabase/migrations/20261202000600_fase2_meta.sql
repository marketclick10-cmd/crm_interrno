-- =============================================================================
-- Migración 0600: Fase 2 (Meta)
--   · jobs_claim filtra por tipo: la app solo recoge los trabajos que sabe
--     procesar (los avisos por email llegan en la Fase 4 y esperan en la cola).
--   · Vista de salud de las conexiones para el panel de agencia.
-- =============================================================================

drop function if exists public.jobs_claim(int);

create or replace function public.jobs_claim(p_limit int default 20, p_kinds text[] default null)
returns setof public.jobs language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_trusted() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
  update public.jobs j set status = 'procesando', locked_at = now(), attempts = j.attempts + 1
  where j.id in (
    select x.id from public.jobs x
    where (p_kinds is null or x.kind = any (p_kinds))
      and ((x.status = 'pendiente' and x.run_after <= now())
        or (x.status = 'procesando' and x.locked_at < now() - interval '10 minutes'))
    order by x.run_after
    limit p_limit
    for update skip locked
  )
  returning j.*;
end $$;

revoke execute on function public.jobs_claim(int, text[]) from public, anon, authenticated;

-- Resumen de la cola para las alertas de la agencia (sin datos personales).
create or replace function public.jobs_health()
returns table (kind text, pending bigint, failed bigint, oldest_pending timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.kind,
         count(*) filter (where j.status in ('pendiente', 'procesando')),
         count(*) filter (where j.status = 'fallido' and j.created_at > now() - interval '30 days'),
         min(j.created_at) filter (where j.status in ('pendiente', 'procesando'))
  from public.jobs j
  where private.is_agency_admin() or private.is_trusted()
  group by j.kind;
$$;
revoke execute on function public.jobs_health() from public, anon;
grant execute on function public.jobs_health() to authenticated;
