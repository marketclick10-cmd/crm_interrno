# Construye Digital · Plataforma de leads y comisiones

Aplicación web multiempresa para:

- recibir los leads de los formularios instantáneos de Meta de cada cliente (Fase 2);
- que cada reformista los gestione desde el móvil;
- calcular la comisión del 5 % sobre los presupuestos aceptados y liquidarla cada mes (Fase 3).

El plan técnico completo está en [`docs/PLAN.md`](docs/PLAN.md).

| Fase | Estado |
|---|---|
| 1 · Base: auth, roles, empresas, RLS, paneles, leads manuales y CSV, estados y reglas, presupuestos con archivo | ✅ Hecha |
| 2 · Meta: webhook, sincronización, pantalla de conexión, guía | Pendiente |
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

Se entra con el email: la app envía un **código de 6 dígitos**. En local los correos no salen a internet; se ven en Mailpit, en http://127.0.0.1:54324.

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

Ejecuta los tests unitarios: importes, comisiones, regla de 48 h, ventana de atribución, teléfonos y CSV de Meta.

```bash
npm run test:integration
```

Ejecuta los tests contra el Supabase local: aislamiento entre empresas por RLS, reglas, idempotencia, duplicados, historial inmutable y liquidación.

```bash
npm run db:reset && npm run test:e2e
```

Ejecuta los flujos en el navegador (Playwright).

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
2. El titular recibe un email de invitación. Desde ese momento entra con su email y un código, sin contraseña. Puede invitar a sus empleados, y tú también desde la ficha de la empresa.
3. **Leads:** mientras la conexión automática con Meta no esté lista (Fase 2), tienes dos vías:
   - descargar el CSV del Centro de clientes potenciales y subirlo en **Leads → Importar CSV**; reimportar el mismo archivo no duplica nada;
   - crear leads sueltos en **Leads → + Lead manual**.
4. **Conexión con Meta:** en la Fase 2 se añade aquí la guía paso a paso, revisada con la documentación actual de Meta. Cubre la app de Meta, los permisos, la revisión, la suscripción de páginas, el acceso a los leads y los tokens.

## Despliegue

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
src/app/api           descargas firmadas; webhook de Meta y cron (Fase 2+)
src/components        UI reutilizable, ficha y lista de leads, formularios de agencia
src/lib/domain        lógica pura y testeada (importes, comisiones, estados, fechas, teléfonos)
src/lib/data          lecturas (siempre con la sesión del usuario → RLS)
src/lib/actions       Server Actions (llaman a las funciones RPC de la base de datos)
src/lib/meta          importación CSV (y cliente de la Graph API en la Fase 2)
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
