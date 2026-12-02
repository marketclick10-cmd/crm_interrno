import { expect, test } from "@playwright/test";
import path from "node:path";
import { login } from "./helpers";

test("el reformista gestiona un lead de nuevo a aceptado con el presupuesto en foto/PDF", async ({ page }) => {
  await login(page, "levante@demo.test");
  await expect(page.getByRole("heading", { name: /Hola, Lucía/ })).toBeVisible();
  await expect(page.getByText("Sin contactar")).toBeVisible();

  await page.getByText("José Martín Díaz").first().click();
  await expect(page.getByRole("link", { name: "Llamar" })).toHaveAttribute("href", /^tel:\+34/);
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/34/);

  // Regla de las 48 h: el lead llegó hace 6 días
  await page.getByRole("button", { name: "Descartado", exact: true }).click();
  await expect(page.locator("option[value=ya_era_cliente]")).toBeDisabled();
  await page.getByRole("button", { name: "Cancelar" }).click();

  // Contactado con nota
  await page.getByRole("button", { name: "Contactado", exact: true }).click();
  await page.locator("#status-note").fill("Quiere visita el lunes");
  await page.getByRole("button", { name: "Guardar: Contactado" }).click();
  await expect(page.getByText("Estado actualizado.")).toBeVisible();
  await expect(page.getByText("Quiere visita el lunes")).toBeVisible();

  // Presupuesto y aceptación con archivo
  await page.getByRole("button", { name: "+ Añadir presupuesto" }).click();
  await page.locator("#amount").fill("8.450,50");
  await page.locator("#label").fill("Plato de ducha");
  await page.getByRole("button", { name: "Guardar presupuesto" }).click();
  await expect(page.getByText("8.450,50 €").first()).toBeVisible();
  await page.getByRole("button", { name: "Marcar aceptado" }).click();
  await page.locator("input[name=file][capture]").setInputFiles(path.join(__dirname, "fixtures", "presupuesto.pdf"));
  await page.getByRole("button", { name: "Confirmar aceptación" }).click();
  await expect(page.getByText("¡Presupuesto aceptado!")).toBeVisible();
  await expect(page.getByText("422,53 €")).toBeVisible();
  await expect(page.getByText("Lead aceptado. Si necesitas cambiar algo")).toBeVisible();
});

test("el reformista no puede ver leads de otra empresa ni el panel de agencia", async ({ page }) => {
  await login(page, "rios@demo.test");
  await page.goto("/agencia");
  await expect(page).toHaveURL(/\/panel$/);
  const res = await page.goto("/panel/leads?estado=aceptado");
  expect(res?.status()).toBe(200);
  await expect(page.getByText("Reformas Levante")).toHaveCount(0);
});
