# Estado actual (resumen para retomar)

- CRM: https://construye-leads.marketclick10.workers.dev · admin agencia: email de la cuenta de Supabase de Zakaria.
- Supabase `ghcfgmmctrznumagrlzi` (eu-central-1). Migraciones 0100–0900 aplicadas (0800 = borrar empresas, a mano el 3/12/2026; 0900 = campañas, por la API de gestión el 7/12/2026). Workers Builds NO aplica migraciones: cada migración nueva hay que aplicarla aparte.
- Correo: Resend con dominio `construyedigital.es` verificado (DNS en IONOS); SMTP de Supabase con Resend;
  plantillas en español; aviso de lead nuevo funcionando (probado).
- Secretos del Worker: CRON_SECRET, META_APP_ID (2033331850605348), META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN,
  RESEND_API_KEY, SUPABASE_SECRET_KEY, TOKEN_ENCRYPTION_KEY.
- Meta: app «Construye Digital CRM» (2033331850605348, modo desarrollo), webhook Page→leadgen verificado y probado
  (llega firmado al CRM). Usuario del sistema `crm_bernat` con la app asignada.
- «Empresa de prueba (borrar)» con un lead de prueba en producción: se puede borrar.

## Publicación automática (3/12/2026)
- Workers Builds conectado a GitHub (`crm_interrno`, rama `main`): cada push a `main` compila
  (`npx opennextjs-cloudflare build`) y publica (`npx wrangler deploy`). Vistas previas de ramas desactivadas.
- Login con contraseña + código por email como alternativa (página «Mi cuenta», `/cuenta`).

## Pendiente
1. Generar/guardar el token del usuario del sistema (caducidad «Nunca», 6 permisos de Lead Ads).
2. Verificación del negocio del portfolio de Construye Digital (salía «Sin verificar»).
3. Textos legales reales en /privacidad y /aviso-legal.
4. Revisión de la app (leads_retrieval, acceso avanzado) y pasar a «En producción».
5. ~~Publicar el cambio a Graph API v27.0~~ (se publica con Workers Builds).
6. Antes de la Fase 3: el Worker está a 2,8/3 MB (plan Free). Conectar Workers Builds a GitHub o plan de pago.
7. Primer cliente: alta + invitación, asignar su página a `crm_bernat`, pegar ID de página + token en
   «Conexión con Meta», Probar conexión, Suscribir página, prueba con la herramienta de leads de prueba de Meta.

---

# Estado del despliegue

## ✅ PUBLICADO: https://construye-leads.marketclick10.workers.dev
- Publicado desde la sesión en la nube con `npm run cf:build` + `npm run cf:deploy:embedded`
  (estáticos incrustados en el Worker; ver `scripts/cf-embed-assets.mjs`). Compilar con las variables de
  `.env.production` y SIN `.env.local` (moverlo antes de compilar).
- Comprobado en producción: login con enlace generado, 6 pantallas de agencia, alta de empresa, sin errores JS,
  cron `/api/cron/jobs` respondiendo 200 cada minuto.
- Migración `0700` (permisos de `service_role`) aplicada: en proyectos nuevos de Supabase no se conceden solos.
- Usuario admin de agencia: el email de la cuenta de Supabase de Zakaria. Base de datos sin datos de ejemplo.
- Limitación actual: el correo por defecto de Supabase solo entrega a miembros del equipo de Supabase y con
  límite de envíos por hora. Para invitar a reformistas hace falta SMTP propio (Resend, Fase 4).
- Pendiente opcional: conectar Workers Builds a GitHub (despliegue automático en cada push) y volver a
  `wrangler.jsonc` con binding de assets.

---


Fecha: 02/12/2026

## Hecho
- **Supabase (producción)**: proyecto `ghcfgmmctrznumagrlzi`, región `eu-central-1` (Fráncfort), plan Free.
  - Migraciones `0100`–`0600` aplicadas y registradas en `supabase_migrations.schema_migrations`.
  - Comprobado: 19 tablas, 29 políticas RLS, 8 tareas `pg_cron`, buckets `presupuestos`, `liquidaciones`, `marca`.
  - Auth: registro público desactivado, OTP de 6 dígitos.
  - **No** se pueden cambiar las plantillas de email en el plan Free sin SMTP propio: el email de acceso trae
    solo un enlace (flujo PKCE, soportado en `/auth/confirm` con `?code=`). Con Resend (Fase 4) se activan las
    plantillas en español de `supabase/templates/`.
  - El correo por defecto de Supabase solo entrega a miembros del equipo de la organización de Supabase.
  - **Sin datos de ejemplo** (base de datos limpia).
- Netlify: se creó un sitio vacío `construye-crm-prueba` que **no se usa** (se puede borrar).

## Hecho además (misma sesión)
- Cloudflare: Worker `construye-leads` creado en la cuenta, workers.dev activado
  (https://construye-leads.marketclick10.workers.dev), bindings de rate limiting aceptados por la cuenta.
- Secretos del Worker: `SUPABASE_SECRET_KEY`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`.
- Vault: `app_base_url` y `cron_secret`. Auth: `site_url` y `uri_allow_list` con la URL de workers.dev.
- `.env.production` (solo valores públicos) para que Cloudflare compile desde GitHub.
- `wrangler deploy` desde la sesión en la nube NO funciona: el proxy sustituye el JWT de subida de assets por
  el token (401 en `/workers/assets/upload`). Se publica con **Workers Builds** conectado al repositorio:
  build `npx opennextjs-cloudflare build`, deploy `npx wrangler deploy`, rama `main`.

## Pendiente (versión anterior de esta lista, por si hay que rehacerlo)
Requisitos: secretos de red del entorno `crm_interrno` para `api.supabase.com` y `api.cloudflare.com`.

1. Leer las claves del proyecto: `GET https://api.supabase.com/v1/projects/ghcfgmmctrznumagrlzi/api-keys?reveal=true`
   (publishable → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, secret → `SUPABASE_SECRET_KEY`).
2. Generar `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`) y `CRON_SECRET`.
3. Compilar con `NEXT_PUBLIC_SUPABASE_URL=https://ghcfgmmctrznumagrlzi.supabase.co`,
   `NEXT_PUBLIC_SITE_URL=https://construye-leads.<subdominio>.workers.dev` y desplegar con
   `npx opennextjs-cloudflare build && npx opennextjs-cloudflare deploy` (wrangler con token por el proxy).
   Subir secretos con `npx wrangler secret put`. Ajustar `vars` de `wrangler.jsonc`.
   Ojo: el binding `ratelimits` requiere que la cuenta lo tenga disponible; si el deploy falla por ello, quitarlo.
4. Supabase Auth (`PATCH /v1/projects/{ref}/config/auth`): `site_url` y `uri_allow_list` con la URL de workers.dev
   (`…/auth/confirm`).
5. Vault (SQL vía `POST /v1/projects/{ref}/database/query`):
   `select vault.create_secret('<url>', 'app_base_url'); select vault.create_secret('<CRON_SECRET>', 'cron_secret');`
6. Crear el usuario admin de agencia con el email que indique Zakaria (el de su cuenta de Supabase):
   `POST https://ghcfgmmctrznumagrlzi.supabase.co/auth/v1/admin/users` no está permitido por la red →
   hacerlo por SQL o añadir el host `ghcfgmmctrznumagrlzi.supabase.co` al entorno; después
   `insert into public.agency_members (user_id) …`.
7. Probar el login y el panel en la URL publicada.

## Aviso: bloqueos de LaLiga (2/12/2026)

Durante los partidos, Vodafone, Orange, MásMóvil y DIGI bloquean las IP de Cloudflare
(104.21.16.1 y 104.21.32.1) y el CRM no carga en España (ERR_QUIC_PROTOCOL_ERROR o la página se queda en blanco).
El CRM sigue funcionando; el problema es la red del usuario. Comprobación: https://hayahora.futbol
Solución propuesta (pendiente, el usuario la ha aplazado): mover la web a Netlify sin tocar Supabase.
Mientras tanto: WARP (1.1.1.1) en modo normal, o esperar a que acabe el partido.

## Campañas (7/12/2026)

- Cada lead tiene «Campaña» (columna `leads.campaign`, migración 0900). Orden: puesta a mano por la agencia →
  campaña que manda Meta (`campaign_name`) → campaña asignada al formulario en «Conexión con Meta» → nombre del formulario → «Sin campaña».
- Meta **no** está mandando `ad_id`/`campaign_*` en los leads: el usuario del sistema no tiene acceso de anuncios (`ads_read`
  + cuenta publicitaria asignada). Por eso la campaña se deduce del **formulario**: una campaña = un formulario.
- La sincronización horaria añade sola los formularios nuevos de la página y los lee desde 30 días atrás.
- Panel: filtro «Campaña» en /agencia/leads, tabla «Leads por campaña» en /agencia, cambio manual en la ficha del lead,
  campaña por formulario en /agencia/empresas/[id]/meta, campo «Campaña» en el alta manual.
- Acceso: si falla la red al renovar la sesión, se reintenta una vez y, si sigue fallando, se pide recargar (503) en vez de mandar al login.

## Reservas de llamada de Cal.com (8/12/2026)

- Campaña «CD | LEADS | PRESUPUESTOS | CALENDARIO»: la landing de presupuestos.construyedigital.es (OVH) reserva llamadas en Cal.com (evento `click-market-409gbc/presupuestos`).
- Cal.com avisa al CRM en `POST /api/cal/webhook` (firma `X-Cal-Signature-256` con el secreto `CAL_WEBHOOK_SECRET`). El webhook de OVH (`/api/cal-webhook.php`, WhatsApp + CAPI) sigue igual: son dos webhooks independientes.
- Reserva creada → lead (origen «Reserva de llamada (Cal.com)», campaña según `lead_connection_forms.campaign_label`). Reprogramada o cancelada → nota en el historial del lead. Reintentos de Cal.com → no duplica.
- Configuración: `lead_connections` (provider `calcom`, empresa «Construye Digital (captación propia)») + `lead_connection_forms` (external_form_id = slug del evento `presupuestos`).
- Migración 1000 (`20261208001000_reservas_calcom.sql`).
