/**
 * Envío de emails con la API de Resend (HTTP, funciona en Workers).
 * Si falta RESEND_API_KEY lanza error: el trabajo se reintentará más tarde.
 */
export interface EmailMessage {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export async function sendEmail(
  msg: EmailMessage,
  cfg: { apiKey?: string; from: string; fetchImpl?: typeof fetch },
): Promise<{ id: string }> {
  if (!cfg.apiKey) throw new Error("Falta RESEND_API_KEY");
  const res = await (cfg.fetchImpl ?? fetch)("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: cfg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? "error"}`);
  return { id: body.id };
}

/**
 * Canal genérico de avisos. Hoy solo email; WhatsApp Business API se añadirá
 * implementando esta misma interfaz (ver whatsapp.ts).
 */
export interface NotificationChannel {
  readonly name: "email" | "whatsapp";
  send(to: string, content: { subject: string; html: string; text: string }): Promise<{ id: string }>;
}
