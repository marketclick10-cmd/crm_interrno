import { hmacSha256Hex } from "@/lib/crypto/encoding";

/**
 * Cliente mínimo de la Graph API de Meta.
 * · La versión sale de META_GRAPH_API_VERSION (nunca escrita en el código).
 * · Añade appsecret_proof cuando hay App Secret (recomendación de seguridad de Meta).
 * · Reintenta errores temporales (429/5xx) y clasifica los errores de token.
 */
export interface GraphConfig {
  version: string;
  appSecret?: string;
  /** Solo para tests: servidor simulado. Por defecto https://graph.facebook.com */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
    readonly subcode?: number,
    readonly type?: string,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
  /** Token caducado, revocado o sin permisos suficientes. */
  get isAuthError(): boolean {
    return this.code === 190 || this.code === 102 || this.code === 10 || this.code === 200 || (this.code !== undefined && this.code >= 200 && this.code < 300);
  }
  get isInvalidField(): boolean {
    return this.code === 100;
  }
  get isTransient(): boolean {
    return this.status === 429 || this.status >= 500 || this.code === 1 || this.code === 2 || this.code === 4 || this.code === 17 || this.code === 32 || this.code === 613;
  }
}

type Params = Record<string, string | number | boolean | undefined>;

export function createGraphClient(cfg: GraphConfig) {
  const base = (cfg.baseUrl ?? "https://graph.facebook.com").replace(/\/$/, "");
  const doFetch = cfg.fetchImpl ?? fetch;

  async function request<T>(method: "GET" | "POST" | "DELETE", path: string, token: string, params: Params = {}): Promise<T> {
    const url = path.startsWith("http") ? new URL(path) : new URL(`${base}/${cfg.version}/${path.replace(/^\//, "")}`);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
    if (!path.startsWith("http")) {
      url.searchParams.set("access_token", token);
      if (cfg.appSecret) url.searchParams.set("appsecret_proof", await hmacSha256Hex(cfg.appSecret, token));
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await doFetch(url, { method, signal: AbortSignal.timeout(15_000) });
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_subcode?: number; type?: string } };
        if (!res.ok || body.error) {
          const e = body.error ?? {};
          throw new MetaApiError(e.message ?? `HTTP ${res.status}`, res.status, e.code, e.error_subcode, e.type);
        }
        return body as T;
      } catch (err) {
        lastError = err;
        const transient = err instanceof MetaApiError ? err.isTransient : true; // red / timeout
        if (!transient || attempt === 2) break;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
    throw lastError;
  }

  return {
    get: <T>(path: string, token: string, params?: Params) => request<T>("GET", path, token, params),
    post: <T>(path: string, token: string, params?: Params) => request<T>("POST", path, token, params),
  };
}

export type GraphClient = ReturnType<typeof createGraphClient>;

// ---------------------------------------------------------------------------
// Tipos de la API de Lead Ads
// ---------------------------------------------------------------------------
export interface GraphLead {
  id: string;
  created_time: string;
  ad_id?: string;
  ad_name?: string;
  adset_id?: string;
  adset_name?: string;
  campaign_id?: string;
  campaign_name?: string;
  form_id?: string;
  platform?: string;
  is_organic?: boolean;
  field_data?: Array<{ name: string; values: string[] }>;
}

export interface GraphPage<T> {
  data: T[];
  paging?: { cursors?: { before?: string; after?: string }; next?: string };
}

/** Campos que pedimos de cada lead. Si Meta rechaza alguno, se reintenta con los básicos. */
export const LEAD_FIELDS_FULL =
  "id,created_time,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id,platform,is_organic,field_data";
export const LEAD_FIELDS_BASIC = "id,created_time,ad_id,form_id,field_data";

export async function fetchLead(graph: GraphClient, leadgenId: string, pageToken: string): Promise<GraphLead> {
  try {
    return await graph.get<GraphLead>(leadgenId, pageToken, { fields: LEAD_FIELDS_FULL });
  } catch (err) {
    if (err instanceof MetaApiError && err.isInvalidField) {
      return graph.get<GraphLead>(leadgenId, pageToken, { fields: LEAD_FIELDS_BASIC });
    }
    throw err;
  }
}

/** Leads de un formulario creados después de `sinceUnix` (todas las páginas). */
export async function fetchFormLeadsSince(
  graph: GraphClient, formId: string, pageToken: string, sinceUnix: number, maxPages = 20,
): Promise<GraphLead[]> {
  const filtering = JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: sinceUnix }]);
  const out: GraphLead[] = [];
  let fields = LEAD_FIELDS_FULL;
  let page: GraphPage<GraphLead>;
  try {
    page = await graph.get<GraphPage<GraphLead>>(`${formId}/leads`, pageToken, { fields, filtering, limit: 100 });
  } catch (err) {
    if (!(err instanceof MetaApiError && err.isInvalidField)) throw err;
    fields = LEAD_FIELDS_BASIC;
    page = await graph.get<GraphPage<GraphLead>>(`${formId}/leads`, pageToken, { fields, filtering, limit: 100 });
  }
  out.push(...page.data);
  for (let i = 1; i < maxPages && page.paging?.next; i++) {
    page = await graph.get<GraphPage<GraphLead>>(page.paging.next, pageToken);
    out.push(...page.data);
  }
  return out;
}

/**
 * Token de página a partir del token guardado. Si es de un usuario del sistema
 * (o de usuario), se pide a Meta el token de la página; si ya es de página, se usa tal cual.
 */
export async function resolvePageToken(graph: GraphClient, pageId: string, storedToken: string): Promise<string> {
  try {
    const res = await graph.get<{ id: string; access_token?: string }>(pageId, storedToken, { fields: "access_token" });
    return res.access_token ?? storedToken;
  } catch (err) {
    if (err instanceof MetaApiError && err.isAuthError) throw err;
    return storedToken;
  }
}
