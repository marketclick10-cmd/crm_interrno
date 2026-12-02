import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/database.types";

export type JobHandler = (payload: Json) => Promise<unknown>;

/**
 * Procesa trabajos pendientes de la cola (tabla jobs). Solo recoge los tipos
 * con manejador; los fallos se reintentan con espera exponencial (jobs_finish).
 */
export async function runJobs(admin: SupabaseClient<Database>, handlers: Record<string, JobHandler>, limit = 20) {
  const { data: jobs, error } = await admin.rpc("jobs_claim", { p_limit: limit, p_kinds: Object.keys(handlers) });
  if (error) throw error;
  const results = { done: 0, failed: 0 };
  for (const job of jobs ?? []) {
    try {
      await handlers[job.kind](job.payload);
      await admin.rpc("jobs_finish", { p_job_id: job.id });
      results.done++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[job ${job.id} ${job.kind}]`, message);
      await admin.rpc("jobs_finish", { p_job_id: job.id, p_error: message });
      results.failed++;
    }
  }
  return results;
}
