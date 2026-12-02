import { expect, test } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { createHmac } from "node:crypto";
import { loadEnvFile } from "node:process";
import { createClient } from "@supabase/supabase-js";
import { encryptToken } from "../../src/lib/crypto/token-cipher";
import { fakeGraph } from "../integration/fake-graph";
import { login } from "./helpers";

/**
 * Recorrido completo con un Meta simulado en http://127.0.0.1:4010 (META_GRAPH_BASE_URL):
 * Meta envía el webhook firmado → la app lo valida, pide el lead a la Graph API,
 * lo guarda → el reformista lo ve en su panel.
 */
loadEnvFile(".env.local");
const PAGE = "100000000000001"; // página de «Reformas Levante (demo)» en los datos de ejemplo
const FORM = "200000000000001";
const fake = fakeGraph(PAGE, FORM);
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
let server: Server;

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const r = await fake.fetchImpl(new URL(req.url!, "http://127.0.0.1:4010"), { method: req.method });
    res.writeHead(r.status, { "Content-Type": "application/json" });
    res.end(await r.text());
  });
  await new Promise<void>((resolve) => server.listen(4010, "127.0.0.1", resolve));
  const { error } = await admin.from("lead_connections").update({
    credentials_ciphertext: await encryptToken("SYSTEM_USER_TOKEN", process.env.TOKEN_ENCRYPTION_KEY!),
    credentials_hint: "…OKEN", status: "pendiente",
  }).eq("external_account_id", PAGE);
  if (error) throw error;
});
test.afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

test("un lead de Meta llega solo al panel del reformista", async ({ page, request }) => {
  // 1. Verificación del webhook (la hace Meta al configurarlo)
  const verify = await request.get(`/api/meta/webhook?hub.mode=subscribe&hub.verify_token=${process.env.META_WEBHOOK_VERIFY_TOKEN}&hub.challenge=reto123`);
  expect(await verify.text()).toBe("reto123");
  expect((await request.get("/api/meta/webhook?hub.mode=subscribe&hub.verify_token=malo&hub.challenge=x")).status()).toBe(403);

  // 2. Un particular rellena el formulario: Meta tiene el lead y avisa por webhook
  const leadgenId = `95${Date.now()}`;
  fake.addLead(leadgenId, "+34677123456");
  const body = JSON.stringify({
    object: "page",
    entry: [{ id: PAGE, time: Math.floor(Date.now() / 1000), changes: [{ field: "leadgen", value: { leadgen_id: leadgenId, page_id: PAGE, form_id: FORM, created_time: Math.floor(Date.now() / 1000) } }] }],
  });
  const forged = await request.post("/api/meta/webhook", { data: body, headers: { "Content-Type": "application/json", "X-Hub-Signature-256": "sha256=" + "a".repeat(64) } });
  expect(forged.status()).toBe(401);
  const signature = "sha256=" + createHmac("sha256", process.env.META_APP_SECRET!).update(body).digest("hex");
  const res = await request.post("/api/meta/webhook", { data: body, headers: { "Content-Type": "application/json", "X-Hub-Signature-256": signature } });
  expect(res.status()).toBe(200);

  // 3. La app lo procesa justo después de responder
  await expect.poll(async () => {
    const { data } = await admin.from("leads").select("full_name, source").eq("external_id", leadgenId).maybeSingle();
    return data?.source;
  }, { timeout: 15_000 }).toBe("meta_webhook");

  // 4. El reformista lo ve como «sin contactar», con sus respuestas y origen
  await login(page, "levante@demo.test");
  const name = `Cliente ${leadgenId.slice(-4)}`;
  await expect(page.getByText(name)).toBeVisible(); // aparece en «Sin contactar»
  await page.getByText(name).first().click();
  await page.waitForURL(/\/panel\/leads\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Reforma de baño", { exact: true })).toBeVisible();
  await expect(page.getByText("Baños diciembre")).toBeVisible();
  await expect(page.getByText(leadgenId)).toBeVisible();
});
