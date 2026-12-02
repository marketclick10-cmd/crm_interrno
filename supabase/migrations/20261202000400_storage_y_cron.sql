-- =============================================================================
-- Migración 0400: Storage privado y tareas programadas
-- BORRADOR PARA REVISIÓN (Fase 0)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Storage: buckets privados. SIN políticas para usuarios: toda subida y descarga
-- pasa por el servidor, que comprueba permisos y emite URLs firmadas de corta
-- duración (descarga 60 s, subida 2 min).
--   presupuestos/{company_id}/{lead_id}/{quote_id}/{archivo}
--   liquidaciones/{company_id}/{settlement_id}.pdf
--   marca/logo.(png|svg)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('presupuestos',  'presupuestos',  false, 15 * 1024 * 1024,
     array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
  ('liquidaciones', 'liquidaciones', false, 10 * 1024 * 1024, array['application/pdf']),
  ('marca',         'marca',         false,  2 * 1024 * 1024, array['image/png', 'image/svg+xml', 'image/jpeg'])
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- Tareas programadas: pg_cron llama a los endpoints /api/cron/* de la app con
-- pg_net. La URL de la app y el secreto se guardan en Supabase Vault (no en el
-- repositorio), así esta migración vale para cualquier entorno:
--   select vault.create_secret('https://panel.ejemplo.es', 'app_base_url');
--   select vault.create_secret('<secreto largo>',          'cron_secret');
-- pg_cron trabaja en UTC; la app calcula fechas en Europe/Madrid.
-- Si las extensiones no existen (p. ej. Postgres sin Supabase), se omite.
-- -----------------------------------------------------------------------------
do $outer$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'pg_cron/pg_net no disponibles: se omiten las tareas programadas';
    return;
  end if;

  create extension if not exists pg_cron;
  create extension if not exists pg_net;

  create or replace function private.call_app(p_path text)
  returns bigint language plpgsql security definer set search_path = '' as $fn$
  declare v_url text; v_secret text; v_id bigint;
  begin
    select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'app_base_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
    if v_url is null or v_secret is null then
      raise warning 'Faltan app_base_url o cron_secret en Vault';
      return null;
    end if;
    select net.http_post(
      url     := v_url || p_path,
      headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret,
                                    'Content-Type', 'application/json'),
      body    := '{}'::jsonb,
      timeout_milliseconds := 25000
    ) into v_id;
    return v_id;
  end $fn$;
  revoke all on function private.call_app(text) from public, anon, authenticated;

  -- Procesar cola (leads de Meta pendientes, avisos, PDFs): cada minuto
  perform cron.schedule('procesar-cola',          '* * * * *',  $c$ select private.call_app('/api/cron/jobs') $c$);
  -- Sincronización de respaldo con Meta: cada hora
  perform cron.schedule('meta-sync',              '7 * * * *',  $c$ select private.call_app('/api/cron/meta-sync') $c$);
  -- Recordatorios y alertas de leads estancados: cada día 08:15 hora peninsular (aprox.)
  perform cron.schedule('recordatorios',          '15 7 * * *', $c$ select private.call_app('/api/cron/reminders') $c$);
  -- Liquidaciones del mes anterior: día 1, 05:30 UTC (06:30/07:30 en Madrid)
  perform cron.schedule('liquidaciones-mensuales','30 5 1 * *', $c$ select private.call_app('/api/cron/settlements') $c$);
  -- Resumen semanal para la agencia: lunes 06:45 UTC
  perform cron.schedule('resumen-semanal',        '45 6 * * 1', $c$ select private.call_app('/api/cron/weekly-digest') $c$);
  -- Conservación de datos y estado de las conexiones de Meta: cada noche
  perform cron.schedule('conservacion-datos',     '20 2 * * *', $c$ select private.call_app('/api/cron/retention') $c$);
  perform cron.schedule('comprobar-conexiones',   '40 6 * * *', $c$ select private.call_app('/api/cron/check-connections') $c$);
  -- Limpieza de trabajos terminados (90 días)
  perform cron.schedule('limpiar-cola',           '0 3 * * 0',
    $c$ delete from public.jobs where status = 'hecho' and finished_at < now() - interval '90 days' $c$);
end
$outer$;
