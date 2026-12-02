import { after, NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { timingSafeEqual } from "@/lib/crypto/encoding";
import { receiveMetaWebhook } from "@/lib/meta/webhook-handler";
import { runPendingJobs } from "@/lib/meta/runtime";
import { allowRequest, clientIp } from "@/lib/rate-limit";

/** Verificación de Meta al configurar el webhook (hub.mode / hub.verify_token / hub.challenge). */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const expected = serverEnv().META_WEBHOOK_VERIFY_TOKEN;
  if (p.get("hub.mode") === "subscribe" && expected && timingSafeEqual(p.get("hub.verify_token") ?? "", expected)) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Evento «leadgen»: se valida, se guarda y se responde 200 al momento. */
export async function POST(request: NextRequest) {
  if (!(await allowRequest("WEBHOOK_LIMITER", clientIp(request.headers)))) {
    return new NextResponse("Too Many Requests", { status: 429 });
  }
  const appSecret = serverEnv().META_APP_SECRET;
  if (!appSecret) return new NextResponse("Not configured", { status: 503 });

  const raw = new Uint8Array(await request.arrayBuffer());
  const { status, leadgenIds } = await receiveMetaWebhook(
    createAdminClient(), raw, request.headers.get("x-hub-signature-256"), appSecret,
  );
  if (status === 200 && leadgenIds.length) {
    // Se procesa justo después de responder; si falla, el cron (cada minuto) lo reintenta.
    after(async () => {
      try {
        await runPendingJobs(leadgenIds.length + 5);
      } catch (err) {
        console.error("[webhook] procesamiento diferido", err);
      }
    });
  }
  return new NextResponse(status === 200 ? "EVENT_RECEIVED" : "Rejected", { status });
}
