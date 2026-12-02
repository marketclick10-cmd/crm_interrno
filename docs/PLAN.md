# Plan técnico · Plataforma de leads y comisiones de Construye Digital

> **Estado (02/12/2026):** plan aprobado. **Fase 1 terminada** (ver README).
> Decisiones tomadas durante la Fase 1:
> - Se aplican todos los supuestos del §8. Remitente de los emails: `correo@construyedigital.es`.
>   El dominio del panel queda pendiente (provisionalmente `panel.construyedigital.es`).
> - Los presupuestos (con subida de PDF o foto y cálculo de comisión) se adelantan a la Fase 1,
>   porque los estados «presupuesto enviado» y «aceptado» dependen de ellos. La Fase 3 queda para
>   liquidaciones con PDF y exportaciones.
> - `cacheComponents` desactivado: todas las pantallas son privadas y dinámicas.
> - Duplicados: si el particular ya está en la base de datos, ese lead es el original aunque el
>   nuevo tenga una fecha de Meta anterior (pasa al importar CSV antiguos).
> - Comprobado en local que la app funciona en el runtime de Cloudflare Workers (OpenNext + `proxy.ts`).

---

## 1. Decisiones técnicas (comprobadas con la documentación actual, diciembre de 2026)

| Tema | Decisión | Por qué / qué he comprobado |
|---|---|---|
| Framework | **Next.js 16** (App Router, Server Components, Server Actions), TypeScript estricto | Requisito. En Next 16 el antiguo `middleware.ts` pasa a llamarse `proxy.ts` y se ejecuta en Node. |
| Despliegue | **Cloudflare Workers + `@opennextjs/cloudflare`** | OpenNext admite todas las versiones 16.x. El `proxy.ts` (middleware de Node) se admite **en modo experimental** desde la 1.20.3 y requiere `nodejs_compat`. **Aviso:** Cloudflare recomienda ahora *vinext* para proyectos nuevos, pero su propio README dice que aún tiene huecos de compatibilidad. Recomiendo seguir con OpenNext, que es más maduro, y **desplegar una preview en Cloudflare ya al final de la Fase 1** (no esperar a la 5) para detectar pronto cualquier incompatibilidad. Plan B si `proxy.ts` falla: dejar el proxy solo para refrescar la sesión con un `middleware.ts` en edge, que aún funciona aunque esté obsoleto. |
| Base de datos | **Supabase** en región UE (París `eu-west-3` o Fráncfort `eu-central-1`) | Postgres + Auth + Storage + RLS + `pg_cron`/`pg_net` + Vault. |
| Reglas de negocio | **En la base de datos** (funciones RPC `security definer` con comprobación de permisos) | La regla de 48 h, los estados, las comisiones y las liquidaciones no se pueden saltar desde ningún sitio (ni la app, ni un script, ni la API REST de Supabase). La app repite las validaciones con Zod solo para dar mensajes rápidos en pantalla. |
| Trabajos en segundo plano | Tabla `jobs` + `ctx.waitUntil` en el Worker + `pg_cron` cada minuto como red de seguridad | El webhook guarda el evento en bruto, encola el trabajo y responde 200 en milisegundos. Si el procesamiento inmediato falla, el cron lo reintenta con espera exponencial. |
| Tareas programadas | **`pg_cron` + `pg_net`** llamando a `/api/cron/*` con un secreto guardado en Supabase Vault | Un único sitio para el calendario. Se evita un Worker propio con `scheduled()`. |
| API de Meta | Versión en `META_GRAPH_API_VERSION` (hoy la más reciente es **v26.0**, publicada el 29/07/2026) | Nunca escrita a mano en el código. |
| Tokens de Meta | **Recomendado: token de usuario del sistema** del portfolio comercial de Construye Digital, asignado a cada página de cliente. Alternativa: token de página de larga duración por cliente. | Como ya sois socios de las páginas, el usuario del sistema evita depender de la sesión personal de nadie y no caduca salvo revocación. Lo confirmo en la Fase 2 con la documentación de Meta. |
| Cifrado de tokens | AES-256-GCM (Web Crypto) en el servidor, clave en `TOKEN_ENCRYPTION_KEY` | La columna cifrada no tiene permiso de lectura para ningún usuario, ni siquiera admins (comprobado en la prueba). |
| Email | **Resend** (API HTTP, funciona en Workers sin SMTP) | Requiere verificar el dominio de envío (SPF/DKIM). |
| PDF | **pdf-lib** (JavaScript puro, compatible con Workers) | `@react-pdf/renderer` y Puppeteer dan problemas en Workers. |
| Exportación | CSV para Excel en español (separador `;`, UTF-8 con BOM) + `.xlsx` | La librería de `.xlsx` la elijo y la pruebo en Workers en la Fase 3. |
| Teléfonos | `libphonenumber-js`, normalizados a E.164 con España (`ES`) como país por defecto | Necesario para los enlaces `tel:`, `wa.me` y la detección de duplicados. |
| Límite de peticiones | Binding *Rate Limiting* de Workers en el webhook y en el login + límites propios de Supabase Auth | |
| Login | Email con **código de 6 dígitos** (OTP) o enlace mágico, sin contraseñas. Registro público desactivado: las altas son solo por invitación. | En el móvil, el código funciona mejor que el enlace, porque el enlace se abre a veces en otro navegador y se pierde la sesión. (Pregunta 6.) |
| Tests | Vitest (unitarios + integración contra Supabase local) y Playwright (2-3 flujos) | Los tests de RLS se ejecutan contra `supabase start` (Docker). |

**Formato y zona horaria:** `Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })` → `1.234,56 €`.
Todas las fechas se muestran en `Europe/Madrid`. Los importes se guardan como `numeric(12,2)` y en TypeScript se
operan en céntimos (enteros) para evitar errores de redondeo.

---

## 2. Cómo fluye un lead

```
Particular rellena el formulario de Meta
   │
   ▼
Meta ──POST leadgen──▶ /api/meta/webhook (Worker)
                          1. Valida X-Hub-Signature-256 (App Secret). Si no coincide → 401.
                          2. Guarda el payload en bruto en inbound_webhook_events.
                          3. Encola un trabajo «meta_fetch_lead» por cada leadgen_id.
                          4. Responde 200 (y lanza el proceso con waitUntil).
                          │
                          ▼
                   Trabajo meta_fetch_lead
                          • page_id/form_id → empresa (lead_connections / lead_connection_forms)
                          • GET /{leadgen_id} con el token descifrado
                          • normaliza teléfono, email y respuestas → ingest_lead()
                              – idempotente por leadgen_id (Meta reenvía eventos)
                              – detecta duplicados (mismo teléfono o email dentro de la ventana)
                              – escribe el historial y encola «notify_new_lead»
                          ▼
                   Email al reformista (tel:, WhatsApp, respuestas, enlace a la ficha)

Cada hora: meta-sync → GET /{form_id}/leads desde la última sincronización → ingest_lead() (lo que falte)
Plan B:    importación CSV del Centro de clientes potenciales → ingest_lead(source='csv_import')
```

Si llega un lead de un formulario que no está registrado pero sí de una página conectada, **no se pierde**:
se guarda, el formulario se añade como `auto_detected` y aparece una alerta en el panel.

---

## 3. Estructura de carpetas

```
construye-leads/
├── src/
│   ├── app/
│   │   ├── (auth)/login/                 # email → código / enlace
│   │   ├── auth/confirm/route.ts         # verificación OTP / invitación
│   │   ├── (legal)/aviso-legal/  (legal)/privacidad/   # [PENDIENTE DE REVISIÓN LEGAL]
│   │   ├── panel/                        # REFORMISTA (móvil primero)
│   │   │   ├── page.tsx                  # inicio: nuevos sin contactar + contadores del mes
│   │   │   ├── leads/page.tsx            # lista con filtros y búsqueda
│   │   │   ├── leads/[id]/page.tsx       # ficha: llamar, WhatsApp, estado en 1-2 toques, presupuestos, historial
│   │   │   ├── resumen/page.tsx          # resumen mensual
│   │   │   └── liquidaciones/[id]/       # detalle, PDF, «Conforme» / «Tengo una duda»
│   │   ├── agencia/                      # AGENCIA
│   │   │   ├── page.tsx                  # dashboard global + gráficas
│   │   │   ├── alertas/
│   │   │   ├── empresas/ nueva/ [id]/{datos,ajustes,usuarios,meta}/
│   │   │   ├── leads/ [id]/ nuevo/ importar/
│   │   │   ├── verificacion/ [muestraId]/
│   │   │   ├── liquidaciones/ [id]/
│   │   │   └── configuracion/            # valores por defecto, logo, equipo de agencia
│   │   └── api/
│   │       ├── meta/webhook/route.ts     # GET verificación + POST leadgen
│   │       ├── cron/[tarea]/route.ts     # jobs, meta-sync, reminders, settlements, weekly-digest, retention, check-connections
│   │       └── archivos/[...]/route.ts   # autoriza y redirige a una URL firmada de 60 s
│   ├── proxy.ts                          # refresco de sesión de Supabase y protección de rutas
│   ├── lib/
│   │   ├── supabase/{server,browser,admin}.ts   # admin = service_role, solo servidor ("server-only")
│   │   ├── auth/guards.ts                # requireAgency(), requireCompanyMember()
│   │   ├── domain/                       # lógica pura y testeable
│   │   │   ├── lead-status.ts            # transiciones permitidas (espejo de la BD para la UI)
│   │   │   ├── money.ts                  # céntimos, formato es-ES
│   │   │   ├── commission.ts  attribution.ts  dates.ts (Europe/Madrid)  phone.ts
│   │   ├── meta/
│   │   │   ├── graph-client.ts           # fetch tipado, versión desde la variable de entorno, reintentos
│   │   │   ├── signature.ts              # HMAC-SHA256, comparación en tiempo constante
│   │   │   ├── webhook.ts  mapping.ts  csv-import.ts  sync.ts
│   │   ├── crypto/token-cipher.ts        # AES-256-GCM
│   │   ├── jobs/{queue,handlers}.ts
│   │   ├── notifications/
│   │   │   ├── notifier.ts               # interfaz Channel { send() }
│   │   │   ├── email-resend.ts
│   │   │   ├── whatsapp.ts               # STUB: estructura preparada, sin implementar
│   │   │   └── templates/                # lead-nuevo, recordatorio, liquidación, resumen-semanal
│   │   ├── pdf/settlement-pdf.ts
│   │   ├── export/{csv,xlsx}.ts
│   │   └── validation/                   # esquemas Zod compartidos
│   └── components/
│       ├── ui/                           # botones, inputs, chips de estado, sheet de móvil...
│       ├── leads/  agency/  charts/
├── supabase/
│   ├── config.toml
│   ├── migrations/                       # versionadas (borrador ya incluido)
│   ├── seed.sql                          # 3 empresas ficticias, leads en todos los estados
│   └── tests/                            # pgTAP opcional
├── tests/
│   ├── unit/                             # comisiones, ventana de atribución, firma, teléfonos
│   ├── integration/                      # RLS A↔B, 48 h, idempotencia webhook (contra Supabase local)
│   └── e2e/                              # Playwright: lead → aceptado → liquidación
├── wrangler.jsonc  open-next.config.ts  next.config.ts
├── .env.example  README.md
└── docs/PLAN.md
```

---

## 4. Modelo de datos

Migraciones en `supabase/migrations/`:

| Archivo | Contenido |
|---|---|
| `…0100_tipos_y_tablas.sql` | Tipos (enums) y todas las tablas con restricciones e índices |
| `…0200_reglas_y_funciones.sql` | Funciones auxiliares, triggers, historial inmutable y las RPC con las reglas de negocio |
| `…0300_rls.sql` | Privilegios y políticas RLS |
| `…0400_storage_y_cron.sql` | Buckets privados y tareas `pg_cron` |

### Tablas

| Tabla | Para qué |
|---|---|
| `profiles` | Un perfil por usuario de Auth (se crea automáticamente) |
| `agency_members` | Equipo de Construye Digital (`agency_admin`) |
| `agency_settings` | Fila única: tus datos para los PDF, el logo y los **valores por defecto** |
| `companies` | Empresas cliente (incluye `notify_emails[]` y `notify_whatsapp`) |
| `company_settings` | Por empresa: `commission_rate`, `attribution_window_months`, `status_update_deadline_days`, `escalation_days`, `quote_followup_days`, `known_contact_window_hours`, `retention_months`. Se copian de los valores por defecto al dar de alta la empresa. Cada cambio queda en la auditoría. |
| `company_members` | Usuarios de cada empresa (`company_owner` / `company_member`) |
| `lead_connections` | **Genérica** (`provider` = `meta`; en el futuro `google_ads`, `web`…). Para Meta: página, token cifrado, estado, última sincronización y último lead recibido |
| `lead_connection_forms` | Formularios de cada conexión |
| `leads` | Ver detalle abajo |
| `lead_events` | Historial **inmutable** (un trigger impide UPDATE, DELETE y TRUNCATE) |
| `inbound_webhook_events` | Payload en bruto de cada webhook (prueba de origen) |
| `jobs` | Cola de trabajos con reintentos |
| `quotes` | Presupuestos (varios por lead): importe sin IVA, fechas, estado y archivo |
| `commissions` | Una por presupuesto aceptado dentro de la ventana. El **% se copia** del momento. Se puede anular con motivo. |
| `settlements` | Liquidación mensual por empresa, con su estado y el nº de factura |
| `verification_samples` / `verification_checks` | Muestras y llamadas de verificación cruzada |
| `notifications` | Registro de avisos enviados; también es la bandeja de salida para WhatsApp en el futuro |
| `audit_log` | Acciones sensibles (cambios de %, importes, anulaciones, correcciones, accesos de admin, supresiones) |

### Cambios respecto al spec (mejoras)

1. **`meta_connections` pasa a ser `lead_connections` + `lead_connection_forms`**, genéricas con `provider`, como pide
   el punto 13 del spec.
2. **Columnas de lead neutras:** `external_id` (= `meta_leadgen_id`), `external_created_at` (= `meta_created_time`),
   `campaign_id`/`campaign_name`, `ad_id`/`ad_name`, `adset_*`, `form_name`, `platform` (fb/ig) e `is_organic`. La
   unicidad va por `(provider, external_id)`. Así, una fuente nueva no obliga a añadir columnas.
3. **La ventana de atribución se copia en cada lead** (`attribution_window_months`, `attribution_starts_at` y
   `attribution_ends_at`). Si mañana cambias de 12 a 6 meses, no cambian las reglas de los leads que ya existen.
   Es lo mismo que se hace con el % de comisión.
4. **`first_response_at`** se guarda para calcular el «% contactados en menos de 24 h» sin recorrer el historial.
5. **`quote_followup_days`** (15 por defecto): un lead en `presupuesto_enviado` puede esperar legítimamente la
   decisión del particular, así que no conviene recordárselo al reformista a los 3 días.
6. **Motivos de rechazo** como enum (`rejection_reason`), separados de los de descarte (pregunta 1).
7. **`inbound_webhook_events` + `jobs`** para la cola y la trazabilidad.
8. **`notifications`** queda preparada como bandeja de salida multicanal.

### Duplicados

Un lead nuevo de la misma empresa, con el mismo teléfono **o** email, que llega dentro de la ventana de atribución
de un lead anterior se marca `is_duplicate` y se enlaza al original (`duplicate_of_lead_id`). Además:

- se añade un evento «contacto repetido» en el historial del original;
- el duplicado no cuenta en las estadísticas, no se puede gestionar (los presupuestos van al original) y no genera
  recordatorios;
- la detección se serializa por empresa con un *advisory lock*, para que dos webhooks simultáneos no creen dos
  originales.

---

## 5. Estados y reglas (implementadas en la BD)

| Regla | Dónde | Comportamiento |
|---|---|---|
| Transición de estado | `lead_change_status()` | El reformista puede moverse entre `contactado`, `visita_programada`, `no_contesta`, `rechazado` y `descartado`, y **reabrir** leads cerrados (el particular vuelve). No puede volver a `nuevo` ni salir de `aceptado`: eso solo lo hace la agencia y queda en la auditoría. |
| `presupuesto_enviado` | `quote_create()` | Se pasa al registrar un presupuesto con importe sin IVA. No se puede elegir a mano si no existe ningún presupuesto. |
| `aceptado` | `quote_accept()` | Solo al aceptar un presupuesto. Exige importe sin IVA, **archivo** (PDF o foto) y fecha de aceptación (no futura ni anterior a la llegada del lead). |
| Motivo obligatorio | `lead_change_status()` | `descartado` → `discard_reason`; `rechazado` → `rejection_reason`; si el motivo es `otro`, la nota es obligatoria. |
| Regla de las 48 h | `lead_change_status()` | `ya_era_cliente` solo se permite dentro de `known_contact_window_hours` desde que el lead llega a la app (`received_at`). Después, solo la agencia. |
| Comisión | `quote_accept()` | Si `accepted_on` cae dentro de la ventana del lead (en hora de Madrid), se crea la comisión con `round(base × %, 2)` y el % del momento. Cada presupuesto aceptado (ampliaciones incluidas) genera la suya. Fuera de la ventana, el presupuesto se registra pero sin comisión, y queda indicado en el historial. |
| Corrección de importes | `quote_update_amount()` | La empresa solo puede corregir antes de aceptar. La agencia también después, siempre que la comisión no esté en una liquidación enviada. Es obligatorio indicar el motivo y queda en la auditoría. |
| Anular comisión | `commission_void()` | Solo la agencia, con motivo, y si no está en una liquidación enviada. |
| Liquidación | `settlement_generate()` | Solo meses cerrados. Incluye **todas las comisiones pendientes con aceptación hasta el último día del mes**, también las registradas tarde de meses anteriores. Los meses sin comisiones no generan liquidación. Se puede regenerar mientras esté en `borrador`. |
| Estados de la liquidación | `settlement_set_status()` / `settlement_respond()` | `borrador → enviada → conforme / en_disputa → facturada (exige nº de factura) → pagada`. Desde `en_disputa` vuelve a `borrador` para corregir. El reformista solo ve las liquidaciones a partir de `enviada`, y es el titular quien responde. |
| Historial | Trigger | Todo cambio genera un `lead_event`. Solo se puede insertar, nunca editar ni borrar. |

---

## 6. RLS y seguridad

**Modelo:** por defecto los usuarios solo tienen permiso de **lectura**, y lo que pueden ver lo filtra RLS. Las
escrituras van por las RPC anteriores, que comprueban permisos al principio. Solo algunas tablas de configuración
de la agencia admiten escritura directa (también filtrada por RLS). `anon` no tiene acceso a nada.

| Tabla | Agencia | Titular / miembro de la empresa |
|---|---|---|
| companies, company_settings | lee y escribe | lee **solo la suya** (incluido su %) |
| company_members | todo | lee los de su empresa; el titular añade o quita `company_member` |
| leads, lead_events, quotes, commissions | lee; escribe por RPC | lee **solo los de su empresa**; escribe por RPC |
| settlements | todo | lee los suyos **excepto los borradores** |
| lead_connections (token) | lee y escribe, **pero no puede leer el token cifrado** | nada |
| verification_*, notifications, audit_log | lee | nada |
| jobs, inbound_webhook_events | nada (solo el servidor) | nada |

**Storage:** los buckets `presupuestos`, `liquidaciones` y `marca` son privados y **no tienen políticas para
usuarios**. El servidor comprueba el permiso con la sesión del usuario y emite una URL firmada (descarga 60 s,
subida 2 min). Las fotos del móvil se comprimen en el navegador antes de subirlas.

**Prueba local ya ejecutada** (Postgres 16 con `auth` simulado). Todas las comprobaciones salen bien:

- A ve sus 2 leads y 0 de B. B ve 1. El admin ve 3.
- A no puede cambiar un lead de B, ni actualizar el estado con un UPDATE directo, ni crear leads, ni borrar el
  historial, ni leer el token.
- Idempotencia: reenviar `L1` no crea un segundo lead. Un teléfono repetido se marca como duplicado.
- Regla de 48 h: el reformista recibe el error esperado y el admin puede hacerlo (queda `correccion_admin` en la
  auditoría).
- Aceptar sin archivo da error. Con una ruta de otra empresa también.
- Comisión: 12.000,50 € × 5 % = **600,03 €**.
- La liquidación de noviembre se genera con 1 línea. La de B, sin comisiones, no se genera.
- La anonimización conserva los importes, borra los datos personales y encola el borrado del archivo.

Estas comprobaciones pasarán a ser tests formales de Vitest en la Fase 1.

**Otras medidas:**

- Cabeceras de seguridad: CSP, HSTS, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`.
- `server-only` en todo lo que usa `service_role`.
- El acceso de un admin a la ficha de un lead o a una exportación se registra en `audit_log`.

**RGPD (encargado del tratamiento):**

- Botón «Exportar datos del lead» (JSON + PDF del historial).
- Botón «Suprimir» (`lead_anonymize`), que conserva importes y comisiones anonimizados.
- Conservación: cada noche se anonimizan los leads sin presupuesto aceptado con más de `retention_months` (24
  por defecto).
- Los PDF de liquidación solo muestran el nombre abreviado («Juan G.»).

---

## 7. Fases y qué podrás probar al final de cada una

| Fase | Contenido | Qué podrás probar |
|---|---|---|
| **1 · Base** | Proyecto Next 16 + OpenNext, Supabase local, migraciones y seed, login por invitación, panel de agencia (empresas, usuarios, ajustes, leads manuales, importación CSV) y panel del reformista (inicio, lista, ficha, estados, notas, historial). Tests de RLS y de las 48 h. **Preview desplegada en Cloudflare.** | Entrar como agencia y como reformista de 2 empresas, comprobar que no se ven entre sí, mover leads por todos los estados, ver la regla de 48 h e importar un CSV real del Centro de clientes potenciales. |
| **2 · Meta** | Webhook (verificación, firma, cola), lectura del lead en la Graph API, sincronización horaria, pantalla de conexión con «Probar conexión», cifrado de tokens, avisos de token caducado y guía del README. Tests de firma e idempotencia. | Lanzar un lead de prueba con la herramienta de pruebas de Lead Ads de Meta y verlo entrar en la app en segundos. Desconectar el webhook y ver que la sincronización lo recupera. |
| **3 · Dinero** | Presupuestos con subida de PDF o foto desde el móvil, comisiones, liquidaciones mensuales con PDF y tu logo, estados hasta `pagada`, exportación CSV/XLSX/PDF. Tests de comisiones y de la ventana de atribución. | Aceptar presupuestos (incluida una ampliación), generar la liquidación del mes, revisarla como reformista (Conforme / Tengo una duda) y descargar el PDF. |
| **4 · Control** | Email de lead nuevo (tel:, WhatsApp, respuestas), recordatorios y escalado, email de liquidación, resumen semanal, panel de alertas, verificación cruzada con guion e informe de discrepancias, dashboard con gráficas. | Recibir los emails reales, ver alertas de leads estancados, generar una muestra de verificación y registrar llamadas. |
| **5 · Producción** | Proyecto Supabase UE de producción, Vault y cron, Worker en tu dominio, Resend con dominio verificado, copias de seguridad (PITR / `pg_dump` programado), límites de peticiones, revisión de seguridad y checklist final. Alta del primer cliente real de principio a fin. | Dar de alta a tus 2 clientes reales. |

---

## 8. Supuestos que aplico si no me dices lo contrario

Están recogidos en las preguntas de abajo. Si respondes «OK a todo», aplico estos valores:

1. **Motivos de rechazo:** `precio`, `eligio_otra_empresa`, `pospone_o_no_hace_obra`, `plazos`, `otro` (con nota).
2. **Obra cancelada después de aceptar:** la comisión se mantiene, porque se genera al aceptar. Solo tú puedes
   anularla, con motivo.
3. **Reapertura:** el reformista puede reabrir leads `rechazado`, `no_contesta` o `descartado`. Solo la agencia
   puede tocar un lead `aceptado`.
4. **Respuesta a la liquidación:** solo el titular (`company_owner`) marca «Conforme» o «Tengo una duda».
5. **Equipo del reformista:** el titular puede invitar a sus empleados (`company_member`). Tú puedes invitar a
   cualquiera.
6. **Login:** email + código de 6 dígitos (también vale el enlace), sin contraseñas.
7. **Regla de 48 h:** se cuenta desde que el lead llega a la app. La **ventana de 12 meses** se cuenta desde la
   fecha de Meta.
8. **Recordatorios:** a los 3 días sin cambios; alerta en tu panel 3 días después. Para `presupuesto_enviado`,
   a los 15 días.
9. **Duplicados:** también se avisa por email al reformista, con el texto «Esta persona ya te escribió el …».
10. **Liquidaciones sin comisiones:** no se generan.

---

## 9. Fuentes consultadas

- Next.js 16, guía de actualización: https://nextjs.org/docs/app/guides/upgrading/version-16
- Convención `proxy.ts`: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- OpenNext para Cloudflare: https://opennext.js.org/cloudflare
- Versiones de OpenNext para Cloudflare: https://github.com/opennextjs/opennextjs-cloudflare/releases
- Soporte de middleware Node en OpenNext: https://github.com/opennextjs/opennextjs-cloudflare/pull/1309
- Cloudflare y OpenNext: https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- vinext: https://blog.cloudflare.com/vinext-nextjs-on-vite/
- Repositorio de vinext: https://github.com/cloudflare/vinext
- Graph API v26: https://developers.facebook.com/blog/post/2026/07/29/introducing-graph-api-v26-and-marketing-api-v26/
- Webhooks de leads de Meta: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen
- Recuperar leads de Meta: https://developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving
- Niveles de acceso de Meta: https://developers.facebook.com/documentation/development/graph-api/overview/access-levels

> Nota: desde este entorno en la nube no se puede acceder directamente a `developers.facebook.com`,
> `developers.cloudflare.com` ni `opennext.js.org`. La información viene de los resultados de búsqueda de esas
> páginas oficiales. Antes de la Fase 2 conviene permitir esos dominios en el entorno para leer la documentación
> completa de Meta.
