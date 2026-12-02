import { describe, expect, it, vi } from "vitest";
import { createHmac, randomBytes } from "node:crypto";
import { verifyMetaSignature } from "@/lib/meta/signature";
import { parseLeadgenWebhook } from "@/lib/meta/webhook";
import { decryptToken, encryptToken, tokenHint } from "@/lib/crypto/token-cipher";
import { graphLeadToIngest } from "@/lib/meta/lead-mapping";
import { createGraphClient, fetchLead, MetaApiError } from "@/lib/meta/graph";

const SECRET = "app-secret-de-prueba";
const sign = (body: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

const samplePayload = {
  object: "page",
  entry: [{
    id: "100000000000001",
    time: 1764600000,
    changes: [
      { field: "leadgen", value: { leadgen_id: 444444444444, page_id: 100000000000001, form_id: "200000000000001", adgroup_id: "300", ad_id: "300", created_time: 1764600000 } },
      { field: "feed", value: { item: "post" } },
    ],
  }],
};

describe("firma X-Hub-Signature-256", () => {
  const body = JSON.stringify(samplePayload);
  it("acepta una firma correcta", async () => {
    expect(await verifyMetaSignature(body, sign(body), SECRET)).toBe(true);
    expect(await verifyMetaSignature(new TextEncoder().encode(body), sign(body).toUpperCase().replace("SHA256=", "sha256="), SECRET)).toBe(true);
  });
  it("rechaza otro secreto, cuerpo alterado o cabecera ausente/mal formada", async () => {
    expect(await verifyMetaSignature(body, sign(body, "otro"), SECRET)).toBe(false);
    expect(await verifyMetaSignature(body.replace("444444444444", "444444444445"), sign(body), SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, null, SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, sign(body).replace("sha256=", "sha1="), SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, "sha256=abc", SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, sign(body), "")).toBe(false);
  });
  it("firma sobre los bytes exactos (con caracteres no ASCII)", async () => {
    const raw = '{"object":"page","entry":[{"id":"1","changes":[{"field":"leadgen","value":{"leadgen_id":"9","nota":"cañería"}}]}]}';
    expect(await verifyMetaSignature(new TextEncoder().encode(raw), sign(raw), SECRET)).toBe(true);
  });
});

describe("cuerpo del webhook leadgen", () => {
  it("extrae los leads y descarta otros campos", () => {
    expect(parseLeadgenWebhook(samplePayload)).toEqual([
      { leadgenId: "444444444444", pageId: "100000000000001", formId: "200000000000001", adId: "300", createdTime: 1764600000 },
    ]);
  });
  it("ignora objetos que no son páginas o cuerpos raros", () => {
    expect(parseLeadgenWebhook({ object: "user", entry: [] })).toEqual([]);
    expect(parseLeadgenWebhook(null)).toEqual([]);
    expect(parseLeadgenWebhook({ object: "page", entry: [{ id: "1", changes: [{ field: "leadgen", value: {} }] }] })).toEqual([]);
  });
});

describe("cifrado de tokens (AES-256-GCM)", () => {
  const key = randomBytes(32).toString("base64");
  it("cifra y descifra; cada cifrado es distinto", async () => {
    const a = await encryptToken("EAAG-token-secreto", key);
    const b = await encryptToken("EAAG-token-secreto", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("EAAG");
    expect(await decryptToken(a, key)).toBe("EAAG-token-secreto");
    expect(tokenHint("EAAG-token-secreto")).toBe("…reto");
  });
  it("falla con otra clave o si se manipula", async () => {
    const enc = await encryptToken("token", key);
    await expect(decryptToken(enc, randomBytes(32).toString("base64"))).rejects.toThrow();
    const [v, iv, data] = enc.split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    await expect(decryptToken(`${v}:${iv}:${flipped.toString("base64")}`, key)).rejects.toThrow();
  });
  it("exige una clave de 32 bytes", async () => {
    await expect(encryptToken("x", Buffer.from("corta").toString("base64"))).rejects.toThrow(/32 bytes/);
  });
});

describe("lead de la Graph API → base de datos", () => {
  it("normaliza campos estándar y guarda el resto como respuestas", () => {
    const payload = graphLeadToIngest(
      {
        id: "444444444444",
        created_time: "2026-12-01T10:15:00+0000",
        ad_id: "300", ad_name: "Vídeo baño", campaign_name: "Baños", form_id: "200", platform: "ig", is_organic: false,
        field_data: [
          { name: "full_name", values: ["Rosa Herrera"] },
          { name: "phone_number", values: ["+34622111333"] },
          { name: "email", values: ["Rosa@Ejemplo.test"] },
          { name: "city", values: ["Torrent"] },
          { name: "¿qué_obra_quieres_hacer?", values: ["Reforma de baño"] },
        ],
      },
      { companyId: "c", connectionId: "k", pageId: "100", formName: "Baños", source: "meta_webhook" },
    );
    expect(payload).toMatchObject({
      provider: "meta", external_id: "444444444444", external_created_at: "2026-12-01T10:15:00.000Z",
      full_name: "Rosa Herrera", phone_e164: "+34622111333", email: "rosa@ejemplo.test", municipality: "Torrent",
      ad_name: "Vídeo baño", campaign_name: "Baños", platform: "ig", form_name: "Baños", source: "meta_webhook",
      form_answers: [{ pregunta: "¿qué obra quieres hacer?", respuesta: "Reforma de baño" }],
    });
  });
});

describe("cliente de la Graph API", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  it("usa la versión configurada y firma con appsecret_proof", async () => {
    const fetchImpl = vi.fn(async () => ok({ id: "1", created_time: "x" }));
    const graph = createGraphClient({ version: "v26.0", appSecret: SECRET, fetchImpl: fetchImpl as unknown as typeof fetch });
    await graph.get("123", "TOKEN", { fields: "id" });
    const url = new URL(String((fetchImpl.mock.calls[0] as unknown[])[0]));
    expect(url.pathname).toBe("/v26.0/123");
    expect(url.searchParams.get("appsecret_proof")).toBe(createHmac("sha256", SECRET).update("TOKEN").digest("hex"));
  });
  it("reintenta errores temporales y no los de token", async () => {
    let calls = 0;
    const flaky = (async () => (++calls < 2 ? new Response("{}", { status: 503 }) : ok({ id: "1" }))) as unknown as typeof fetch;
    await createGraphClient({ version: "v26.0", fetchImpl: flaky }).get("1", "T");
    expect(calls).toBe(2);
    calls = 0;
    const expired = (async () => { calls++; return new Response(JSON.stringify({ error: { message: "Session has expired", code: 190 } }), { status: 400 }); }) as unknown as typeof fetch;
    const err = (await createGraphClient({ version: "v26.0", fetchImpl: expired }).get("1", "T").catch((e: unknown) => e)) as MetaApiError;
    expect(err).toBeInstanceOf(MetaApiError);
    expect(err.isAuthError).toBe(true);
    expect(calls).toBe(1);
  });
  it("si Meta no acepta algún campo, pide el lead con los básicos", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (u: URL) => {
      const fields = new URL(u).searchParams.get("fields")!;
      seen.push(fields);
      return fields.includes("ad_name")
        ? new Response(JSON.stringify({ error: { message: "(#100) Tried accessing nonexisting field", code: 100 } }), { status: 400 })
        : ok({ id: "1", created_time: "2026-12-01T10:00:00+0000", field_data: [] });
    }) as unknown as typeof fetch;
    const lead = await fetchLead(createGraphClient({ version: "v26.0", fetchImpl }), "1", "T");
    expect(lead.id).toBe("1");
    expect(seen).toHaveLength(2);
  });
});
