import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { runJobs } from "@/lib/jobs/runner";
import { graphFromEnv, processLeadgen, type MetaDeps } from "./service";

/** Dependencias reales (producción). */
export function metaDeps(): MetaDeps {
  const env = serverEnv();
  if (!env.TOKEN_ENCRYPTION_KEY) throw new Error("Falta TOKEN_ENCRYPTION_KEY");
  return { admin: createAdminClient(), graph: graphFromEnv(env), encryptionKey: env.TOKEN_ENCRYPTION_KEY };
}

/** Manejadores de la cola disponibles hoy. Los avisos por email se añaden en la Fase 4. */
export function jobHandlers(deps: MetaDeps) {
  return {
    meta_fetch_lead: async (payload: unknown) => {
      const p = payload as { leadgenId: string; pageId: string; formId?: string | null };
      await processLeadgen(deps, p);
    },
    storage_delete: async (payload: unknown) => {
      const p = payload as { bucket: string; paths: string[] };
      const { error } = await deps.admin.storage.from(p.bucket).remove(p.paths);
      if (error) throw error;
    },
  };
}

export async function runPendingJobs(limit = 25) {
  const deps = metaDeps();
  return runJobs(deps.admin, jobHandlers(deps), limit);
}
