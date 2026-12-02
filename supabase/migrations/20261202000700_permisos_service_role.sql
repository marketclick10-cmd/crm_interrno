-- =============================================================================
-- Migración 0700: permisos explícitos para el rol del servidor (service_role)
--
-- Los proyectos nuevos de Supabase ya no conceden automáticamente privilegios
-- sobre las tablas nuevas a los roles de la API. El servidor (webhook de Meta,
-- cola de trabajos, invitaciones, cron) usa service_role, que salta RLS pero
-- necesita privilegios de tabla. Los usuarios (authenticated) siguen con los
-- permisos mínimos de la migración 0300.
-- =============================================================================
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
