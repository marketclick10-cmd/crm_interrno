import { defineConfig, devices } from "@playwright/test";

/**
 * Flujos clave en navegador. Requisitos: `npx supabase start` y datos de ejemplo
 * recién cargados (`npx supabase db reset`). Los emails se leen de Mailpit.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL: "http://localhost:3000", trace: "off", locale: "es-ES", timezoneId: "Europe/Madrid" },
  projects: [
    { name: "movil", use: { ...devices["Pixel 7"] }, testMatch: /reformista|meta-webhook/ },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] }, testMatch: /agencia/ },
  ],
  webServer: { command: "npm run dev", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
});
