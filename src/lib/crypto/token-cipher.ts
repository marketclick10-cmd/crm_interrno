import { base64ToBytes, bytesToBase64 } from "./encoding";

/**
 * Cifrado de tokens de Meta con AES-256-GCM (Web Crypto, funciona en Workers).
 * Formato guardado: "v1:<iv base64>:<cifrado+etiqueta base64>".
 * La clave (32 bytes en base64) vive solo en la variable de entorno TOKEN_ENCRYPTION_KEY.
 */
const VERSION = "v1";

async function importKey(keyB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(keyB64.trim());
  if (raw.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY debe tener 32 bytes en base64 (openssl rand -base64 32)");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptToken(plain: string, keyB64: string): Promise<string> {
  const key = await importKey(keyB64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain));
  return `${VERSION}:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(data))}`;
}

export async function decryptToken(stored: string, keyB64: string): Promise<string> {
  const [version, ivB64, dataB64] = stored.split(":");
  if (version !== VERSION || !ivB64 || !dataB64) throw new Error("Formato de token cifrado no reconocido");
  const key = await importKey(keyB64);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(ivB64) }, key, base64ToBytes(dataB64));
  return new TextDecoder().decode(plain);
}

/** Últimos 4 caracteres, para reconocer el token en pantalla sin mostrarlo. */
export function tokenHint(token: string): string {
  return `…${token.slice(-4)}`;
}
