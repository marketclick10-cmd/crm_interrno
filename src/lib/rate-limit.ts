import "server-only";

type Limiter = { limit: (opts: { key: string }) => Promise<{ success: boolean }> };

/**
 * Límite de peticiones con el binding «Rate Limiting» de Cloudflare Workers
 * (configurado en wrangler.jsonc). Fuera de Cloudflare (desarrollo, tests) no limita.
 */
export async function allowRequest(binding: "WEBHOOK_LIMITER" | "LOGIN_LIMITER", key: string): Promise<boolean> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as Record<string, Limiter | undefined>;
    const limiter = env[binding];
    if (!limiter) return true;
    return (await limiter.limit({ key })).success;
  } catch {
    return true;
  }
}

export function clientIp(headers: Headers): string {
  return headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconocida";
}
