import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { runJobs } from "@/lib/jobs/runner";
import { graphFromEnv, processLeadgen, type MetaDeps } from "./service";
import { notifyNewLead } from "@/lib/notifications/handlers";
import { publicEnv } from "@/lib/env";

/** Dependencias reales (producción). */
export function metaDeps(): MetaDeps {
  const env = serverEnv();
  if (!env.TOKEN_ENCRYPTION_KEY) throw new Error("Falta TOKEN_ENCRYPTION_KEY");
  return { admin: createAdminClient(), graph: graphFromEnv(env), encryptionKey: env.TOKEN_ENCRYPTION_KEY };
}

/** Manejadores de la cola. */
export function jobHandlers(deps: MetaDeps) {
  return {
    meta_fetch_lead: async (payload: unknown) => {
      const p = payload as { leadgenId: string; pageId: string; formId?: string | null };
      await processLeadgen(deps, p);
    },
    notify_new_lead: async (payload: unknown) => {
      const env = serverEnv();
      await notifyNewLead(
        { admin: deps.admin, siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL, resendApiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM },
        payload as { lead_id: string },
      );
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
