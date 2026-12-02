import { formatPhone, telHref, whatsappHref } from "@/lib/domain/phone";
import { formatDateTime } from "@/lib/domain/dates";

/** Escapa texto para insertarlo en HTML (los datos vienen de un formulario público). */
export function esc(value: string | null | undefined): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export interface NewLeadEmailData {
  companyName: string;
  leadUrl: string;
  fullName: string | null;
  phone: string | null;
  email: string | null;
  municipality: string | null;
  receivedAt: string;
  answers: Array<{ pregunta: string; respuesta: string }>;
  isDuplicate: boolean;
}

export function newLeadEmail(d: NewLeadEmailData) {
  const name = d.fullName || "Sin nombre";
  const firstName = name.split(" ")[0];
  const wa = d.phone
    ? whatsappHref(d.phone, `Hola ${firstName}, soy de ${d.companyName}. Te escribo por la solicitud de presupuesto que nos dejaste.`)
    : null;
  const subject = d.isDuplicate ? `${name} ha vuelto a escribir` : `Nuevo cliente: ${name}${d.municipality ? ` (${d.municipality})` : ""}`;
  const button = (href: string, label: string, color: string) =>
    `<a href="${esc(href)}" style="display:inline-block;background:${color};color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold;margin:0 8px 8px 0">${esc(label)}</a>`;
  const answers = d.answers
    .map((a) => `<tr><td style="padding:6px 0;color:#6b7280;font-size:13px">${esc(a.pregunta)}</td></tr><tr><td style="padding:0 0 10px;font-weight:bold">${esc(a.respuesta)}</td></tr>`)
    .join("");

  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;max-width:520px;margin:0 auto;padding:20px">
<p style="margin:0 0 4px;color:#ea580c;font-weight:bold">${esc(d.companyName)}</p>
<h2 style="margin:0 0 6px">${d.isDuplicate ? "Esta persona ha vuelto a escribir" : "Tienes un cliente nuevo"}</h2>
<p style="margin:0 0 16px;color:#6b7280">${esc(formatDateTime(d.receivedAt))} · Llama cuanto antes: los primeros minutos cuentan.</p>
<p style="font-size:20px;font-weight:bold;margin:0">${esc(name)}</p>
<p style="margin:4px 0 16px">${esc([formatPhone(d.phone), d.municipality].filter(Boolean).join(" · "))}${d.email ? `<br>${esc(d.email)}` : ""}</p>
<p>${d.phone ? button(telHref(d.phone), "Llamar", "#ea580c") : ""}${wa ? button(wa, "WhatsApp", "#059669") : ""}${button(d.leadUrl, "Abrir ficha", "#1f2937")}</p>
${answers ? `<table style="width:100%;border-top:1px solid #e5e7eb;margin-top:12px;padding-top:8px">${answers}</table>` : ""}
<p style="margin-top:20px;font-size:12px;color:#9ca3af">Recuerda actualizar el estado en el panel después de llamar. Aviso enviado por Construye Digital.</p>
</body></html>`;

  const text = [
    `${d.isDuplicate ? "Esta persona ha vuelto a escribir" : "Tienes un cliente nuevo"} · ${d.companyName}`,
    name,
    [formatPhone(d.phone), d.municipality, d.email].filter(Boolean).join(" · "),
    ...d.answers.map((a) => `${a.pregunta}: ${a.respuesta}`),
    `Ficha: ${d.leadUrl}`,
  ].join("\n");

  return { subject, html, text };
}
