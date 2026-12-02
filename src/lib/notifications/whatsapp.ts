import type { NotificationChannel } from "./email";

/**
 * Preparado para el futuro: avisos por WhatsApp Business API (Cloud API de Meta).
 * NO implementado todavía (fuera del alcance actual). Al implementarlo, registrar
 * cada envío en la tabla `notifications` con channel = 'whatsapp', igual que el email.
 */
export const whatsappChannel: NotificationChannel = {
  name: "whatsapp",
  async send() {
    throw new Error("Los avisos por WhatsApp aún no están disponibles");
  },
};
