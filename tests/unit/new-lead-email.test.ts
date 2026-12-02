import { describe, expect, it, vi } from "vitest";
import { newLeadEmail } from "@/lib/notifications/new-lead";
import { sendEmail } from "@/lib/notifications/email";

const base = {
  companyName: "Reformas Levante", leadUrl: "https://crm.test/panel/leads/1", fullName: "Rosa Herrera",
  phone: "+34622111333", email: "rosa@ejemplo.test", municipality: "Torrent", receivedAt: "2026-12-02T10:00:00Z",
  answers: [{ pregunta: "¿Qué obra?", respuesta: "Baño <completo>" }], isDuplicate: false,
};

describe("email de lead nuevo", () => {
  it("incluye llamar, WhatsApp, respuestas y enlace a la ficha", () => {
    const e = newLeadEmail(base);
    expect(e.subject).toBe("Nuevo cliente: Rosa Herrera (Torrent)");
    expect(e.html).toContain('href="tel:+34622111333"');
    expect(e.html).toContain("https://wa.me/34622111333?text=");
    expect(e.html).toContain("https://crm.test/panel/leads/1");
    expect(e.text).toContain("¿Qué obra?: Baño <completo>");
  });
  it("escapa el HTML que venga del formulario", () => {
    const e = newLeadEmail({ ...base, fullName: '<script>alert(1)</script>' });
    expect(e.html).not.toContain("<script>");
    expect(e.html).toContain("&lt;completo&gt;");
  });
  it("avisa distinto si la persona ya había escrito", () => {
    expect(newLeadEmail({ ...base, isDuplicate: true }).subject).toBe("Rosa Herrera ha vuelto a escribir");
  });
  it("envía por la API de Resend con el remitente configurado", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "msg_1" }), { status: 200 }));
    const r = await sendEmail({ to: ["a@b.es"], subject: "s", html: "h", text: "t" }, { apiKey: "re_x", from: "CD <correo@construyedigital.es>", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(r.id).toBe("msg_1");
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).from).toBe("CD <correo@construyedigital.es>");
    await expect(sendEmail({ to: ["a@b.es"], subject: "s", html: "h", text: "t" }, { from: "x" })).rejects.toThrow(/RESEND_API_KEY/);
  });
});
