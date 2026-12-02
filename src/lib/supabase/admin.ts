import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";

/**
 * Cliente con la clave secreta: SALTA RLS.
 * Úsalo solo después de comprobar permisos con el cliente del usuario, y solo para:
 * altas de usuarios (Auth Admin), URLs firmadas de Storage, webhook de Meta y cron.
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
