import type { Page } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324/api/v1";

async function otpFor(email: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`);
    const json = (await res.json()) as { messages?: Array<{ Subject: string }> };
    const msg = json.messages?.find((m) => /\d{6}/.test(m.Subject));
    if (msg) return msg.Subject.match(/(\d{6})/)![1];
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No ha llegado el código a ${email}`);
}

/** Login real con código: email → código de 6 dígitos (leído de Mailpit) → panel. */
export async function login(page: Page, email: string) {
  await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`, { method: "DELETE" });
  await page.goto("/login");
  await page.getByRole("button", { name: /Entra con un código/ }).click();
  await page.getByLabel("Tu email").fill(email);
  await page.getByRole("button", { name: "Recibir código" }).click();
  await page.locator("#token").fill(await otpFor(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // Los usuarios de ejemplo no tienen contraseña: se salta la pantalla de crearla.
  if (new URL(page.url()).pathname === "/cuenta") {
    await page.getByRole("link", { name: "Ahora no, ir al panel" }).click();
    await page.waitForURL((url) => url.pathname !== "/cuenta");
  }
}
