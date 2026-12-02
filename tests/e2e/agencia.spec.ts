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
