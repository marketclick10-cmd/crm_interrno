import type { GraphLead } from "@/lib/meta/graph";

/**
 * Meta simulado para tests: responde a los endpoints que usa la integración.
 * Se le pueden añadir leads y forzar errores (p. ej. token caducado).
 */
export function fakeGraph(pageId: string, formId: string) {
  const leads = new Map<string, GraphLead>();
  const state = { tokenExpired: false, subscribed: false, calls: [] as string[] };

  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  const fetchImpl = (async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^\/v\d+\.\d+\//, "");
    state.calls.push(`${init?.method ?? "GET"} ${path}`);
    if (state.tokenExpired) return json({ error: { message: "Error validating access token: Session has expired", code: 190 } }, 400);
    if (path === pageId && url.searchParams.get("fields") === "access_token") return json({ id: pageId, access_token: "PAGE_TOKEN" });
    if (path === pageId) return json({ id: pageId, name: "Página de pruebas" });
    if (path === `${pageId}/subscribed_apps`) {
      if (init?.method === "POST") { state.subscribed = true; return json({ success: true }); }
      return json({ data: state.subscribed ? [{ id: "app", name: "Construye Digital", subscribed_fields: ["leadgen"] }] : [] });
    }
    if (path === `${pageId}/leadgen_forms`) return json({ data: [{ id: formId, name: "Presupuesto baño", status: "ACTIVE" }] });
    if (path === `${formId}/leads`) {
      const filter = url.searchParams.get("filtering");
      const since = filter ? (JSON.parse(filter)[0].value as number) : 0;
      const data = [...leads.values()]
        .filter((l) => new Date(l.created_time).getTime() / 1000 > since)
        .sort((a, b) => b.created_time.localeCompare(a.created_time));
      return json({ data: url.searchParams.get("limit") === "1" ? data.slice(0, 1) : data });
    }
    const lead = leads.get(path);
    if (lead) return json(lead);
    return json({ error: { message: `Unsupported get request: ${path}`, code: 100 } }, 400);
  }) as unknown as typeof fetch;

  function addLead(id: string, phone: string, createdAt = new Date()): GraphLead {
    const lead: GraphLead = {
      id, created_time: createdAt.toISOString().replace("Z", "+0000"), form_id: formId,
      ad_id: "120200001", ad_name: "Vídeo baño", campaign_id: "120200003", campaign_name: "Baños diciembre",
      platform: "fb", is_organic: false,
      field_data: [
        { name: "full_name", values: [`Cliente ${id.slice(-4)}`] },
        { name: "phone_number", values: [phone] },
        { name: "email", values: [`cliente${id.slice(-4)}@ejemplo.test`] },
        { name: "¿qué_obra_quieres_hacer?", values: ["Reforma de baño"] },
      ],
    };
    leads.set(id, lead);
    return lead;
  }

  return { fetchImpl, state, addLead };
}
