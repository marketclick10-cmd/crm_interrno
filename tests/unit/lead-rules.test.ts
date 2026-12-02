import { describe, expect, it } from "vitest";
import { allowedTargets, canMarkKnownClient, knownClientHoursLeft, needsReason } from "@/lib/domain/lead-status";
import { attributionEnd, isWithinAttribution } from "@/lib/domain/attribution";

const H = 3_600_000;

describe("regla de las 48 h («Ya era cliente»)", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  it("se permite dentro del plazo", () => {
    expect(canMarkKnownClient(new Date(now.getTime() - 47 * H), 48, false, now)).toBe(true);
    expect(canMarkKnownClient(new Date(now.getTime() - 48 * H), 48, false, now)).toBe(true);
  });
  it("no se permite pasado el plazo", () => {
    expect(canMarkKnownClient(new Date(now.getTime() - 48 * H - 1000), 48, false, now)).toBe(false);
  });
  it("la agencia siempre puede", () => {
    expect(canMarkKnownClient(new Date(now.getTime() - 500 * H), 48, true, now)).toBe(true);
  });
  it("respeta el plazo configurado por empresa", () => {
    expect(canMarkKnownClient(new Date(now.getTime() - 30 * H), 24, false, now)).toBe(false);
    expect(knownClientHoursLeft(new Date(now.getTime() - 10 * H), 48, now)).toBe(38);
    expect(knownClientHoursLeft(new Date(now.getTime() - 60 * H), 48, now)).toBe(0);
  });
});

describe("transiciones de estado ofrecidas en la ficha", () => {
  it("«aceptado» nunca se elige a mano", () => {
    expect(allowedTargets("presupuesto_enviado", { isAgency: true, hasQuote: true })).not.toContain("aceptado");
  });
  it("«presupuesto enviado» solo si hay presupuesto", () => {
    expect(allowedTargets("contactado", { isAgency: false, hasQuote: false })).not.toContain("presupuesto_enviado");
    expect(allowedTargets("contactado", { isAgency: false, hasQuote: true })).toContain("presupuesto_enviado");
  });
  it("un lead aceptado solo lo cambia la agencia", () => {
    expect(allowedTargets("aceptado", { isAgency: false, hasQuote: true })).toEqual([]);
    expect(allowedTargets("aceptado", { isAgency: true, hasQuote: true }).length).toBeGreaterThan(0);
  });
  it("volver a «nuevo» es solo de la agencia", () => {
    expect(allowedTargets("contactado", { isAgency: false, hasQuote: false })).not.toContain("nuevo");
    expect(allowedTargets("contactado", { isAgency: true, hasQuote: false })).toContain("nuevo");
  });
  it("se pueden reabrir leads cerrados", () => {
    expect(allowedTargets("no_contesta", { isAgency: false, hasQuote: false })).toContain("contactado");
    expect(allowedTargets("descartado", { isAgency: false, hasQuote: false })).toContain("contactado");
  });
  it("rechazado y descartado exigen motivo", () => {
    expect(needsReason("rechazado")).toBe("rejection");
    expect(needsReason("descartado")).toBe("discard");
    expect(needsReason("contactado")).toBeNull();
  });
});

describe("ventana de atribución", () => {
  it("suma meses como Postgres (31 de enero + 1 mes = 28/29 de febrero)", () => {
    expect(attributionEnd(new Date("2026-01-31T10:00:00Z"), 1).toISOString()).toBe("2026-02-28T10:00:00.000Z");
    expect(attributionEnd(new Date("2026-03-15T10:00:00Z"), 12).toISOString()).toBe("2027-03-15T10:00:00.000Z");
  });
  it("cuenta el último día de la ventana (en hora de Madrid)", () => {
    const end = "2027-03-15T22:30:00Z"; // 15/03 a las 23:30 en Madrid
    expect(isWithinAttribution("2027-03-15", end)).toBe(true);
    expect(isWithinAttribution("2027-03-16", end)).toBe(false);
    expect(isWithinAttribution("2027-03-16", "2027-03-15T23:30:00Z")).toBe(true); // ya es 16/03 en Madrid
  });
});
