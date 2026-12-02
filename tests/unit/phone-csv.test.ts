import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, whatsappHref } from "@/lib/domain/phone";
import { abbreviateName, normalizeEmail } from "@/lib/domain/names";
import { decodeCsvBuffer, normalizeHeader, parseMetaCsv, stripMetaPrefix } from "@/lib/meta/csv-import";

describe("teléfonos", () => {
  it.each([
    ["600 11 12 22", "+34600111222"],
    ["+34 600111222", "+34600111222"],
    ["0034600111222", "+34600111222"],
    ["p:+34600111222".replace("p:", ""), "+34600111222"],
    ["912 345 678", "+34912345678"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("%s → %s", (raw, e164) => expect(normalizePhone(raw)).toBe(e164));
  it("rechaza números no válidos", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });
  it("formatea y crea enlaces", () => {
    expect(formatPhone("+34600111222")).toBe("600 11 12 22");
    expect(whatsappHref("+34600111222", "Hola")).toBe("https://wa.me/34600111222?text=Hola");
  });
});

describe("nombres y emails", () => {
  it("abrevia para las liquidaciones", () => {
    expect(abbreviateName("Juan García López")).toBe("Juan G.");
    expect(abbreviateName("Ana")).toBe("Ana");
    expect(abbreviateName("")).toBe("—");
  });
  it("normaliza emails", () => {
    expect(normalizeEmail(" Ana@Ejemplo.ES ")).toBe("ana@ejemplo.es");
    expect(normalizeEmail("no-es-email")).toBeNull();
  });
});

describe("CSV del Centro de clientes potenciales de Meta", () => {
  const csv = [
    "id,created_time,ad_name,campaign_name,form_id,platform,¿qué_obra_quieres_hacer?,full_name,phone_number,email,city,lead_status",
    "l:1234567890123,2026-11-28T18:22:10+01:00,Vídeo cocina,Cocinas,f:999,fb,Reforma de cocina,Rosa Herrera,p:+34622111333,Rosa@Ejemplo.test,Torrent,CREATED",
    "l:1234567890124,2026-11-29T10:05:00+01:00,Vídeo cocina,Cocinas,f:999,ig,Encimera,,,,,CREATED",
  ].join("\n");

  it("normaliza encabezados y prefijos", () => {
    expect(normalizeHeader("Número de teléfono")).toBe("numero_de_telefono");
    expect(stripMetaPrefix("p:+34600")).toBe("+34600");
    expect(stripMetaPrefix("l:123")).toBe("123");
  });

  it("mapea columnas estándar y guarda las preguntas como respuestas", () => {
    const r = parseMetaCsv(csv);
    expect(r.rows).toHaveLength(1); // la fila sin nombre, teléfono ni email se descarta
    const lead = r.rows[0];
    expect(lead.external_id).toBe("1234567890123");
    expect(lead.external_created_at).toBe("2026-11-28T17:22:10.000Z");
    expect(lead.phone_raw).toBe("+34622111333");
    expect(lead.email).toBe("rosa@ejemplo.test");
    expect(lead.municipality).toBe("Torrent");
    expect(lead.external_form_id).toBe("999");
    expect(lead.form_answers).toEqual([{ pregunta: "¿qué obra quieres hacer?", respuesta: "Reforma de cocina" }]);
    expect(r.answerColumns).toEqual(["¿qué_obra_quieres_hacer?"]);
  });

  it("lee exportaciones en UTF-16 con tabuladores", () => {
    const tsv = "id\tfull_name\tphone_number\nl:555555\tLuis Pérez\tp:600111222\n";
    const buf = new Uint8Array([0xff, 0xfe, ...Array.from(tsv).flatMap((ch) => [ch.charCodeAt(0) & 0xff, ch.charCodeAt(0) >> 8])]);
    const r = parseMetaCsv(decodeCsvBuffer(buf.buffer));
    expect(r.rows[0]).toMatchObject({ external_id: "555555", full_name: "Luis Pérez", phone_raw: "600111222" });
  });

  it("une nombre y apellidos si vienen separados", () => {
    const r = parseMetaCsv("first_name,last_name,email\nMaría,Ruiz,m@e.es\n");
    expect(r.rows[0].full_name).toBe("María Ruiz");
  });
});
