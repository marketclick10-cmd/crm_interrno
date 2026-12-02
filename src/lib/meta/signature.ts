import { hmacSha256Hex, timingSafeEqual } from "@/lib/crypto/encoding";

/**
 * Valida la cabecera X-Hub-Signature-256 de Meta: "sha256=" + HMAC-SHA256 del
 * cuerpo EXACTO recibido (sin volver a serializar el JSON), con el App Secret.
 */
export async function verifyMetaSignature(
  rawBody: string | Uint8Array,
  header: string | null | undefined,
  appSecret: string,
): Promise<boolean> {
  if (!header || !appSecret) return false;
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!match) return false;
  const expected = await hmacSha256Hex(appSecret, rawBody);
  return timingSafeEqual(expected, match[1].toLowerCase());
}
