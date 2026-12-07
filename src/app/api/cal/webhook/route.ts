import { after, NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { receiveCalWebhook } from "@/lib/calcom/webhook-handler";
import { runPendingJobs } from "@/lib/meta/runtime";
import { allowRequest, clientIp } from "@/lib/rate-limit";

/** Webhook de Cal.com (reservas de llamada): Reserva creada, reprogramada y cancelada. */
export async function POST(request: NextRequest) {
  if (!(await allowRequest("WEBHOOK_LIMITER", clientIp(request.headers)))) {
    return NextResponse.json({ error: "Too Many Requests" }, { status: 429 });
  }
  const secret = serverEnv().CAL_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "CAL_WEBHOOK_SECRET sin configurar" }, { status: 503 });

  const raw = new Uint8Array(await request.arrayBuffer());
  const result = await receiveCalWebhook(createAdminClient(), raw, request.headers.get("x-cal-signature-256"), secret);
  if (result.createdLeadId) {
    // Aviso al momento al reformista; si falla, el cron (cada minuto) lo reintenta.
    after(async () => {
      try {
        await runPendingJobs(10);
      } catch (err) {
        console.error("[cal] procesamiento diferido", err);
      }
    });
  }
  return NextResponse.json(result.body, { status: result.status });
}
