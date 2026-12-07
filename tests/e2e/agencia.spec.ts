import { expect, test } from "@playwright/test";
import path from "node:path";
import { login } from "./helpers";

test("la agencia da de alta una empresa con su titular", async ({ page }) => {
  await login(page, "agencia@demo.test");
  await page.getByRole("link", { name: "+ Nueva empresa" }).click();
  const name = `Reformas E2E ${Date.now()}`;
  await page.getByLabel("Nombre comercial *").fill(name);
  await page.getByLabel("Comisión (%) *").fill("4,5");
  await page.getByLabel("Nombre", { exact: true }).fill("Titular E2E");
  await page.getByLabel("Email", { exact: true }).fill(`titular.${Date.now()}@e2e.test`);
  await page.getByRole("button", { name: "Dar de alta la empresa" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Titular E2E")).toBeVisible();
  await expect(page.getByLabel("Comisión (%) *")).toHaveValue("4,5");
});

test("la agencia importa el CSV de Meta sin duplicar", async ({ page }) => {
  await login(page, "agencia@demo.test");
  await page.goto("/agencia/leads/importar");
  await page.getByLabel("Empresa *").selectOption({ label: "Albañilería Sierra (demo)" });
  await page.getByLabel("Archivo CSV de Meta *").setInputFiles(path.join(__dirname, "fixtures", "meta-export.csv"));
  await expect(page.getByText("2 leads encontrados")).toBeVisible();
  await page.getByRole("button", { name: "Importar 2 leads" }).click();
  await expect(page.getByText(/Importación terminada: 2 nuevos/)).toBeVisible();
  await page.getByRole("button", { name: "Importar 2 leads" }).click();
  await expect(page.getByText(/0 nuevos, 0 duplicados, 2 ya existían/)).toBeVisible();
});

test("la agencia ve, filtra, agrupa y cambia la campaña de los leads", async ({ page }) => {
  await login(page, "agencia@demo.test");
  // Resumen: tabla «Leads por campaña»
  await expect(page.getByRole("heading", { name: "Leads por campaña" })).toBeVisible();

  // Alta manual con campaña nueva
  const campaign = `Campaña E2E ${Date.now()}`;
  await page.goto("/agencia/leads/nuevo");
  await page.getByLabel("Empresa *").selectOption({ label: "Albañilería Sierra (demo)" });
  await page.getByLabel("Nombre y apellidos *").fill("Cliente Campaña");
  await page.getByLabel("Teléfono *").fill(`6${String(Date.now()).slice(-8)}`);
  await page.getByLabel("Campaña").fill(campaign);
  await page.getByRole("button", { name: /Guardar|Crear|Dar de alta/ }).click();
  await expect(page.getByText(campaign).first()).toBeVisible();

  // Filtro por campaña en la lista
  await page.goto("/agencia/leads");
  await page.getByLabel("Campaña", { exact: true }).selectOption({ label: campaign });
  await expect(page).toHaveURL(/campana=/);
  await expect(page.getByText("Cliente Campaña")).toBeVisible();
  await expect(page.locator("ul > li")).toHaveCount(1);

  // Cambiar la campaña desde la ficha
  await page.getByText("Cliente Campaña").click();
  await page.getByRole("button", { name: "Cambiar" }).click();
  await page.getByLabel("Campaña", { exact: true }).fill(`${campaign} (2)`);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText(`${campaign} (2)`).first()).toBeVisible();
  await expect(page.getByText("(puesta a mano)")).toBeVisible();

  // En el resumen aparece la campaña y enlaza a sus leads
  await page.goto("/agencia");
  await page.getByRole("link", { name: `${campaign} (2)` }).click();
  await expect(page.getByText("Cliente Campaña")).toBeVisible();
});
