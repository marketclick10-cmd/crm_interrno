import "server-only";
import { z } from "zod";

/**
 * Variables secretas: solo se leen en el servidor y nunca llegan al navegador.
 * Se validan de forma perezosa para que un secreto aún no configurado (p. ej. Meta
 * en la Fase 1) no impida arrancar la app.
 */
const schema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(10),
  EMAIL_FROM: z.string().default("Construye Digital <correo@construyedigital.es>"),
  RESEND_API_KEY: z.string().optional(),
  META_GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v27.0"),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
  /** Solo para tests contra un servidor de Meta simulado. */
  META_GRAPH_BASE_URL: z.url().optional(),
  TOKEN_ENCRYPTION_KEY: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  /** Clave secreta del webhook de Cal.com (la misma que se pone en Cal.com). */
  CAL_WEBHOOK_SECRET: z.string().optional(),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= schema.parse(process.env);
  return cached;
}
