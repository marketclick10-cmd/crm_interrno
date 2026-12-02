import Papa from "papaparse";

/**
 * Importación del CSV que se descarga del Centro de clientes potenciales de Meta
 * (o de Ads Manager). Funciona tanto en el navegador (vista previa) como en el
 * servidor. Meta exporta a veces en UTF-16 con tabuladores y con prefijos en los
 * valores («l:123», «p:+34600…»): aquí se normaliza todo.
 */

export interface CsvLead {
  external_id: string | null;
  external_created_at: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  adset_id: string | null;
  adset_name: string | null;
  ad_id: string | null;
  ad_name: string | null;
  external_form_id: string | null;
  form_name: string | null;
  platform: string | null;
  is_organic: boolean | null;
  full_name: string | null;
  phone_raw: string | null;
  email: string | null;
  municipality: string | null;
  postal_code: string | null;
  form_answers: Array<{ pregunta: string; respuesta: string }>;
}

export interface CsvParseResult {
  rows: CsvLead[];
  columns: string[];
  answerColumns: string[];
  errors: string[];
}

/** Normaliza un encabezado: minúsculas, sin tildes, con guiones bajos. */
export function normalizeHeader(h: string): string {
  return h
    .replace(/^﻿/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!:.,()]/g, "")
    .replace(/\s+/g, "_");
}

export const ALIASES: Record<string, keyof CsvLead | "first_name" | "last_name" | "ignore"> = {
  id: "external_id", lead_id: "external_id", leadgen_id: "external_id",
  created_time: "external_created_at", fecha_de_creacion: "external_created_at", hora_de_creacion: "external_created_at",
  campaign_id: "campaign_id", campaign_name: "campaign_name", nombre_de_la_campana: "campaign_name",
  adset_id: "adset_id", adset_name: "adset_name", nombre_del_conjunto_de_anuncios: "adset_name",
  ad_id: "ad_id", ad_name: "ad_name", nombre_del_anuncio: "ad_name",
  form_id: "external_form_id", form_name: "form_name", nombre_del_formulario: "form_name",
  platform: "platform", plataforma: "platform",
  is_organic: "is_organic", es_organico: "is_organic",
  full_name: "full_name", nombre_completo: "full_name", nombre_y_apellidos: "full_name",
  first_name: "first_name", nombre: "first_name",
  last_name: "last_name", apellidos: "last_name", apellido: "last_name",
  phone_number: "phone_raw", phone: "phone_raw", numero_de_telefono: "phone_raw", telefono: "phone_raw", movil: "phone_raw",
  email: "email", correo_electronico: "email", correo: "email",
  city: "municipality", ciudad: "municipality", municipio: "municipality", localidad: "municipality", poblacion: "municipality",
  post_code: "postal_code", zip_code: "postal_code", zip: "postal_code", codigo_postal: "postal_code", cp: "postal_code",
  lead_status: "ignore", estado_del_cliente_potencial: "ignore", inbox_url: "ignore", is_qualified: "ignore",
  is_quality: "ignore", is_converted: "ignore", retailer_item_id: "ignore", vehicle: "ignore",
};

/** Quita los prefijos que Meta añade en sus exportaciones («l:», «p:», «ag:»…). */
export function stripMetaPrefix(v: string): string {
  return v.trim().replace(/^(l|ag|as|c|f|p):/, "").trim();
}

function parseDate(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function humanize(header: string): string {
  const s = header.replace(/^﻿/, "").replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Decodifica el archivo detectando UTF-16 (habitual en exportaciones de Meta). */
export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes);
}

export function parseMetaCsv(text: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.replace(/^﻿/, "").trim(),
  });
  const columns = parsed.meta.fields ?? [];
  const mapping = new Map(columns.map((c) => [c, ALIASES[normalizeHeader(c)]]));
  const answerColumns = columns.filter((c) => !mapping.get(c));
  const errors = parsed.errors.slice(0, 5).map((e) => `Fila ${(e.row ?? 0) + 2}: ${e.message}`);

  const rows: CsvLead[] = parsed.data.map((record) => recordToLead(Object.entries(record), (col) => mapping.get(col)));

  return { rows: rows.filter((r) => r.full_name || r.phone_raw || r.email), columns, answerColumns, errors };
}

export function emptyLead(): CsvLead {
  return {
    external_id: null, external_created_at: null, campaign_id: null, campaign_name: null, adset_id: null,
    adset_name: null, ad_id: null, ad_name: null, external_form_id: null, form_name: null, platform: null,
    is_organic: null, full_name: null, phone_raw: null, email: null, municipality: null, postal_code: null,
    form_answers: [],
  };
}

/**
 * Convierte pares (campo, valor) en un lead normalizado. Lo usan tanto la
 * importación CSV como la lectura por API (field_data de la Graph API).
 */
export function recordToLead(
  entries: Array<[string, unknown]>,
  keyFor: (col: string) => (typeof ALIASES)[string] | undefined = (col) => ALIASES[normalizeHeader(col)],
): CsvLead {
  const lead = emptyLead();
  let first = "";
  let last = "";
  for (const [col, rawValue] of entries) {
    const value = stripMetaPrefix(String(rawValue ?? ""));
    if (!value) continue;
    const key = keyFor(col);
    if (key === "ignore") continue;
    if (!key) lead.form_answers.push({ pregunta: humanize(col), respuesta: value });
    else if (key === "first_name") first = value;
    else if (key === "last_name") last = value;
    else if (key === "external_created_at") lead.external_created_at = parseDate(value);
    else if (key === "is_organic") lead.is_organic = /^(true|1|si|sí|yes)$/i.test(value);
    else if (key === "email") lead.email = value.toLowerCase();
    else if (key === "form_answers") continue;
    else lead[key] = value;
  }
  if (!lead.full_name && (first || last)) lead.full_name = `${first} ${last}`.trim();
  return lead;
}
