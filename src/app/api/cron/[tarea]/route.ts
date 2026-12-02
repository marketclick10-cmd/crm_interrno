import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/server-env";
import { timingSafeEqual } from "@/lib/crypto/encoding";
import { metaDeps, runPendingJobs } from "@/lib/meta/runtime";
import { checkConnection, syncConnection } from "@/lib/meta/service";

/**
 * Tareas programadas. Las llama pg_cron (Supabase) con
 * «Authorization: Bearer <CRON_SECRET>». Ver migración 0400.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/cron/[tarea]">) {
  const secret = serverEnv().CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { tarea } = await ctx.params;
  const started = Date.now();

  switch (tarea) {
    case "jobs": {
      const result = await runPendingJobs(25);
      return NextResponse.json({ tarea, ...result, ms: Date.now() - started });
    }
    case "meta-sync":
    case "check-connections": {
      const deps = metaDeps();
      const { data: conns } = await deps.admin
        .from("lead_connections").select("id").eq("provider", "meta").neq("status", "desconectada").not("credentials_ciphertext", "is", null);
      const results: Array<{ id: string; ok: boolean; created?: number; error?: string }> = [];
      for (const c of conns ?? []) {
        try {
          if (tarea === "meta-sync") {
            const r = await syncConnection(deps, c.id);
            results.push({ id: c.id, ok: true, created: r.created });
          } else {
            await checkConnection(deps, c.id);
            results.push({ id: c.id, ok: true });
          }
        } catch (err) {
          results.push({ id: c.id, ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
      return NextResponse.json({ tarea, results, ms: Date.now() - started });
    }
    case "reminders":
    case "weekly-digest":
    case "retention":
      return NextResponse.json({ tarea, pendiente: "Fase 4" }, { status: 202 });
    case "settlements":
      return NextResponse.json({ tarea, pendiente: "Fase 3" }, { status: 202 });
    default:
      return NextResponse.json({ error: "Tarea desconocida" }, { status: 404 });
  }
}
