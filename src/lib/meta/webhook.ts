import { z } from "zod";

/**
 * Cuerpo del webhook «leadgen» de Meta:
 * { object: "page", entry: [{ id, time, changes: [{ field: "leadgen", value: { leadgen_id, page_id, form_id, ad_id, adgroup_id, created_time } }] }] }
 */
const id = z.union([z.string(), z.number()]).transform((v) => String(v));

const changeSchema = z.object({
  field: z.string(),
  value: z
    .object({
      leadgen_id: id.optional(),
      page_id: id.optional(),
      form_id: id.optional(),
      ad_id: id.optional(),
      adgroup_id: id.optional(),
      created_time: z.union([z.number(), z.string()]).optional(),
    })
    .passthrough(),
});

const bodySchema = z.object({
  object: z.string(),
  entry: z.array(z.object({ id: id, time: z.number().optional(), changes: z.array(changeSchema).default([]) })).default([]),
});

export interface LeadgenNotification {
  leadgenId: string;
  pageId: string;
  formId: string | null;
  adId: string | null;
  createdTime: number | null;
}

export function parseLeadgenWebhook(json: unknown): LeadgenNotification[] {
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success || parsed.data.object !== "page") return [];
  const out: LeadgenNotification[] = [];
  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      if (change.field !== "leadgen" || !change.value.leadgen_id) continue;
      const created = change.value.created_time;
      out.push({
        leadgenId: change.value.leadgen_id,
        pageId: change.value.page_id ?? entry.id,
        formId: change.value.form_id ?? null,
        adId: change.value.ad_id ?? change.value.adgroup_id ?? null,
        createdTime: typeof created === "number" ? created : created ? Math.floor(new Date(created).getTime() / 1000) : null,
      });
    }
  }
  return out;
}
