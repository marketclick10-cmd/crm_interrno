// Configuración de OpenNext para Cloudflare.
// La app no usa ISR ni caché incremental (todo es privado y dinámico),
// así que no se necesita bucket R2 de caché.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
