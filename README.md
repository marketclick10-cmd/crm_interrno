# Construye Digital · Plataforma de leads y comisiones

Aplicación web multiempresa para:

- recibir los leads de los formularios instantáneos de Meta de cada cliente (Fase 2);
- que cada reformista los gestione desde el móvil;
- calcular la comisión del 5 % sobre los presupuestos aceptados y liquidarla cada mes (Fase 3).

El plan técnico completo está en [`docs/PLAN.md`](docs/PLAN.md).

| Fase | Estado |
|---|---|
| 1 · Base: auth, roles, empresas, RLS, paneles, leads manuales y CSV, estados y reglas, presupuestos con archivo | ✅ Hecha |
| 2 · Meta: webhook, sincronización, pantalla de conexión, guía | ✅ Hecha (probada con un Meta simulado; falta conectar la app real) |
| 3 · Dinero: liquidaciones mensuales con PDF, exportación | Pendiente (las comisiones ya se calculan) |
| 4 · Control: emails, recordatorios, alertas, verificación cruzada, resumen semanal | Pendiente |
| 5 · Producción: despliegue, dominio, copias de seguridad | Pendiente |

## Stack

- **Aplicación:** Next.js 16 (App Router, Server Actions), TypeScript estricto y Tailwind CSS v4.
- **Datos:** Supabase (Postgres, Auth, Storage, RLS, `pg_cron`). Las reglas de negocio viven en funciones de la base de datos.
- **Despliegue:** Cloudflare Workers con `@opennextjs/cloudflare`.
- **Validación y tests:** Zod, Vitest y Playwright.

## Requisitos

- Node.js 22 o superior.
- Docker, para el Supabase local.
- La CLI de Supabase se instala con el proyecto: usa `npx supabase …`.

## Arrancar en local

```bash
npm install
```

```bash
npx supabase start
```

```bash
npx supabase status -o env
```

Copia `.env.example` a `.env.local` y rellena los valores con la salida del último comando:

- `API_URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `PUBLISHABLE_KEY` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SECRET_KEY` → `SUPABASE_SECRET_KEY`

```bash
npm run dev
```

Abre http://localhost:3000. Para volver a los datos de ejemplo:

```bash
npm run db:reset
```

### Usuarios de ejemplo

Se entra con email y contraseña, o con un **código de 6 dígitos** por email (primera vez o contraseña olvidada); después se crea la contraseña en *Mi cuenta*. En local los correos no salen a internet; se ven en Mailpit, en http://127.0.0.1:54324.

| Email | Rol |
|---|---|
| `agencia@demo.test` | Admin de agencia |
| `levante@demo.test` | Titular de «Reformas Levante (demo)» |
| `equipo.levante@demo.test` | Empleado de «Reformas Levante (demo)» |
| `rios@demo.test` | Titular de «Fontanería Ríos (demo)» (comisión del 6 %) |
| `sierra@demo.test` | Titular de «Albañilería Sierra (demo)» |

Cada empresa tiene leads en todos los estados, un duplicado y presupuestos aceptados con su comisión.

## Tests

```bash
npm test
```

Ejecuta los tests unitarios: importes, comisiones, regla de 48 h, ventana de atribución, teléfonos, CSV de Meta, firma del webhook, cifrado de tokens y cliente de la Graph API.

```bash
npm run test:integration
```

Ejecuta los tests contra el Supabase local: aislamiento entre empresas por RLS, reglas, idempotencia, duplicados, historial inmutable, liquidación, y webhook y sincronización con un Meta simulado.

```bash
npm run db:reset && npm run test:e2e
```

Ejecuta los flujos en el navegador (Playwright), incluido un lead que llega por webhook desde un Meta simulado hasta el móvil del reformista. Ese test necesita las variables `META_*` de desarrollo descritas en `.env.example`.

Los tests de integración crean sus propias empresas y usuarios, y se niegan a ejecutarse contra un Supabase que no sea local. Los e2e necesitan los datos de ejemplo recién cargados.

Otras comprobaciones:

```bash
npm run typecheck
```

```bash
npm run lint
```

Para probar la app en el runtime de Cloudflare (workerd) en local, crea antes `.dev.vars` con las variables no públicas de `.env.local`:

```bash
npm run cf:preview
```

## Variables de entorno

Están todas en [`.env.example`](.env.example) con su explicación. Hay dos tipos:

- **Públicas (`NEXT_PUBLIC_*`):** se incrustan al compilar, así que deben estar definidas en el entorno donde se ejecuta `npm run cf:build`.
- **Secretas** (`SUPABASE_SECRET_KEY`, `META_APP_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `RESEND_API_KEY`…): solo existen en el servidor. En Cloudflare se suben con:

```bash
npx wrangler secret put NOMBRE
```

La versión de la Graph API de Meta va en `META_GRAPH_API_VERSION` (hoy `v26.0`).

## Dar de alta un cliente nuevo

1. **Panel de agencia → Empresas → + Nueva empresa.** Rellena:
   - los datos de la empresa y los emails de avisos;
   - las condiciones (% de comisión, ventana de atribución, plazo de «Ya era cliente»…);
   - el nombre y email del titular.
2. El titular recibe un email de invitación. Al pulsarlo crea su contraseña y desde entonces entra con email y contraseña. Si la olvida, entra con un código por email y la cambia en **Mi cuenta**. Puede invitar a sus empleados, y tú también desde la ficha de la empresa.
3. **Conexión con Meta:** Empresas → (empresa) → Conexión con Meta.
   - Pega el ID de la página y el token del usuario del sistema y pulsa **Guardar**.
   - Pulsa **Probar conexión**: carga los formularios y muestra el último lead.
   - Pulsa **Suscribir página al webhook** y vuelve a **Probar conexión**: todo debe salir en verde.

   La guía completa está en la sección siguiente.
4. **Plan B:** si la app de Meta aún está en revisión, descarga el CSV del Centro de clientes potenciales y súbelo en **Leads → Importar CSV**. Cuando la conexión funcione, los leads que ya estaban no se duplican.

## Guía de Meta (Lead Ads)

> Revisada con la documentación oficial de Meta (Graph API v26.0, diciembre de 2026). Meta cambia a menudo los nombres de sus menús: si alguno no coincide, busca el equivalente.

### Cómo funciona

1. Un particular rellena el formulario instantáneo.
2. Meta envía un aviso `leadgen` a `https://<dominio-del-panel>/api/meta/webhook`.
3. La app comprueba la firma `X-Hub-Signature-256` con el App Secret, guarda el aviso en bruto y responde 200 al momento.
4. Justo después, la app pide el lead completo a la Graph API (`GET /{leadgen_id}`) con el token de la página, lo guarda y avisa al reformista.
5. Si algo falla:
   - se reintenta cada minuto;
   - además, cada hora la app pide a Meta los leads recientes de cada formulario (`GET /{form_id}/leads` filtrando por `time_created`) y añade los que falten;
   - el mismo lead nunca se guarda dos veces.

### A. Una sola vez: la app de Construye Digital

1. **Crea la app.**
   - Entra en [developers.facebook.com](https://developers.facebook.com) → *Mis apps* → *Crear app*.
   - Elige el tipo **Empresa (Business)** y vincúlala al portfolio comercial de Construye Digital (ya verificado).
2. **Configuración → Básica.**
   - Rellena la URL de la política de privacidad (`https://<dominio-del-panel>/privacidad`), la URL de instrucciones de eliminación de datos, el icono y la categoría.
   - Copia el **identificador de la app** en `META_APP_ID` y la **clave secreta de la app** en `META_APP_SECRET`. Es secreta: súbela con `wrangler secret put`.
3. **Producto Webhooks.**
   - Añádelo y elige el objeto **Page**.
   - URL de devolución: `https://<dominio-del-panel>/api/meta/webhook`.
   - Token de verificación: una cadena larga inventada, la misma que pongas en `META_WEBHOOK_VERIFY_TOKEN`.
   - Suscríbete al campo **`leadgen`**.
   - La app responde sola a la verificación de Meta (`hub.challenge`).
4. **Permisos que hay que pedir:**
   - `leads_retrieval`
   - `pages_manage_metadata` (para suscribir páginas al webhook)
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_ads`
   - `ads_management` (para leer el anuncio y la campaña de cada lead)
5. **Revisión de la app.** Pide **acceso avanzado** para esos permisos.
   - Meta exige la verificación del negocio (ya la tienes).
   - Antes de pedir la revisión, Meta exige al menos una llamada correcta con cada permiso en los 30 días anteriores. Hazla con **Probar conexión** en una página de prueba.
   - Graba un vídeo corto que muestre la pantalla de conexión y un lead de prueba llegando al panel.
6. **Modo «En directo».** Pasa la app a *Live* cuando la aprueben. En modo desarrollo **solo se leen los leads de prueba** de personas con rol en la app.
7. **Usuario del sistema** (token que no depende de ninguna persona). En business.facebook.com → *Configuración del negocio*:
   1. *Usuarios → Usuarios del sistema → Añadir*, con rol de administrador.
   2. Asígnale la app.
   3. Pulsa *Generar token*: elige la app, caducidad **«Nunca»** y marca los permisos del punto 4.
   4. Guarda el token en tu gestor de contraseñas: el mismo sirve para todas las páginas que le asignes.

### B. Por cada cliente

1. La **página** del cliente tiene que estar compartida con el portfolio de Construye Digital como socio (ya lo hacéis).
2. En el portfolio de Construye Digital → *Cuentas → Páginas* → la página del cliente → **asigna el usuario del sistema** con la tarea **«Anunciar»** o control total. Meta exige un token de alguien que pueda anunciar en esa página.
3. **Gestor de acceso a clientes potenciales.**
   - Dónde está: en el portfolio del cliente, en *Configuración → Integraciones → Acceso a clientes potenciales*.
   - Si el cliente lo tiene personalizado, añade la app de Construye Digital como **CRM** de esa página. Si no, la app no podrá leer los leads aunque tenga permisos.
   - El diagnóstico «Lectura de leads» de la pantalla de conexión detecta este problema.
4. En el panel: *Empresas → (empresa) → Conexión con Meta*.
   1. Pega el ID de la página y el token del usuario del sistema → **Guardar**. El token se cifra (AES-256-GCM) y no se vuelve a mostrar.
   2. **Probar conexión**: comprueba el token, la página, los formularios (los da de alta solos) y el último lead.
   3. **Suscribir página al webhook**, que hace `POST /{page_id}/subscribed_apps` con `subscribed_fields=leadgen`.
   4. **Probar conexión** otra vez: todo en verde.
5. **Prueba real.**
   - En la *herramienta de pruebas de anuncios para clientes potenciales* de Meta (developers.facebook.com/tools/lead-ads-testing), elige la página y el formulario y crea un lead.
   - Debe aparecer en el panel en segundos.
   - Para repetir la prueba, borra el lead de prueba desde la misma herramienta.

### C. Tokens, caducidad y avisos

- **Tokens:** el del usuario del sistema con caducidad «Nunca» no caduca por tiempo, pero deja de valer si:
  - se borra el usuario del sistema o se le quita la página;
  - se retiran permisos;
  - se cambia la clave secreta de la app.
- **Comprobación diaria:** cada día la app prueba todas las conexiones. Cada fallo al leer un lead también marca la conexión.
- **Avisos en el panel:** si un token caduca o pierde permisos, la conexión pasa a **«Token caducado o sin permisos»** y aparece un aviso en *Resumen → Requiere atención*. Para arreglarlo, genera un token nuevo y pégalo en la pantalla de conexión.
- **Formulario nuevo:** si llega un lead de un formulario que no estaba dado de alta, se guarda igualmente y aparece en *Requiere atención* para que lo revises.
- **Alternativa sin usuario del sistema:** un token de página de larga duración. Se consigue así:
  1. Saca un token de usuario de larga duración (dura unos 60 días).
  2. Llama a `GET /me/accounts`: el `access_token` de la página que devuelve es de larga duración.

  Es menos cómodo porque depende de una persona concreta.

### D. Tareas programadas

`pg_cron` (Supabase) llama a la app con `CRON_SECRET`:

| Ruta | Frecuencia | Qué hace |
|---|---|---|
| `/api/cron/jobs` | cada minuto | cola de leads pendientes |
| `/api/cron/meta-sync` | cada hora | sincronización de respaldo |
| `/api/cron/check-connections` | cada día | comprueba los tokens |

La configuración está en la migración `0400` y en *Despliegue*, paso 3.

## Despliegue

> **Publicado en pruebas:** https://construye-leads.marketclick10.workers.dev (ver `docs/ESTADO-DESPLIEGUE.md`).

Lo completa la Fase 5, con checklist. Ya está probado que la app compila con OpenNext y funciona en el runtime de Workers en local (los tests e2e pasan contra `wrangler dev`).

1. **Supabase de producción:** crea el proyecto en la UE (París o Fráncfort) y aplica las migraciones:

   ```bash
   npx supabase link --project-ref <ref>
   ```

   ```bash
   npx supabase db push
   ```

   **No cargues `seed.sql` en producción.**
2. **Supabase Auth:**
   - desactiva el registro público (Authentication → Sign In / Providers → *Allow new users to sign up* = off);
   - pon la *Site URL* del panel;
   - copia las plantillas de `supabase/templates/` en Authentication → Email Templates;
   - configura un SMTP propio (Resend) para que los códigos salgan desde `correo@construyedigital.es`.
3. **Vault, para las tareas programadas.** Ejecútalo en el editor SQL:

   ```sql
   select vault.create_secret('https://<dominio-del-panel>', 'app_base_url');
   select vault.create_secret('<el mismo valor que CRON_SECRET>', 'cron_secret');
   ```

4. **Cloudflare:**
   - ajusta `vars` en `wrangler.jsonc`;
   - sube los secretos con `wrangler secret put`;
   - publica con:

   ```bash
   npm run cf:deploy
   ```

   Después asigna el dominio al Worker.

## Estructura

```
src/app/(auth)        login con código y salida
src/app/panel         panel del reformista (móvil primero)
src/app/agencia       panel de agencia
src/app/api           webhook de Meta, tareas programadas y descargas firmadas
src/components        UI reutilizable, ficha y lista de leads, formularios de agencia
src/lib/domain        lógica pura y testeada (importes, comisiones, estados, fechas, teléfonos)
src/lib/data          lecturas (siempre con la sesión del usuario → RLS)
src/lib/actions       Server Actions (llaman a las funciones RPC de la base de datos)
src/lib/meta          webhook, firma, cliente Graph API, sincronización e importación CSV
src/lib/crypto        cifrado de tokens (AES-256-GCM) y utilidades HMAC
supabase/migrations   esquema, reglas, RLS, Storage y cron (versionado)
supabase/seed.sql     datos ficticios para desarrollo
tests/                unit · integration · e2e
```

## Seguridad y datos personales

- **Aislamiento entre empresas:** lo garantiza RLS en Postgres y está cubierto por tests.
- **Permisos de escritura:** los usuarios no pueden escribir directamente en las tablas de leads, presupuestos ni comisiones; todo pasa por funciones que comprueban permisos y reglas.
- **Historial:** es inmutable. Ni siquiera el servidor puede editarlo ni borrarlo.
- **Archivos:** están en Storage privado y solo se accede con URLs firmadas de 60 segundos.
- **Clave secreta de Supabase:** se usa únicamente en el servidor.
- **Auditoría:** se registran los cambios de % e importes, las correcciones de la agencia y los accesos de la agencia a datos de clientes.
- **Textos legales:** aviso legal y privacidad están marcados `[PENDIENTE DE REVISIÓN LEGAL]`.
