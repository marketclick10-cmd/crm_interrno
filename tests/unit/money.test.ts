import { describe, expect, it } from "vitest";
import { centsToDecimal, formatEuros, parseEurosInput, toCents } from "@/lib/domain/money";
import { commissionCents, formatRate } from "@/lib/domain/commission";

describe("formato de importes (es-ES)", () => {
  it("usa punto de miles, coma decimal y € al final", () => {
    expect(formatEuros(1234.56)).toBe("1.234,56 €");
    expect(formatEuros("1000")).toBe("1.000,00 €");
    expect(formatEuros(0.5)).toBe("0,50 €");
    expect(formatEuros(123456, { fromCents: true })).toBe("1.234,56 €");
  });
});

describe("parseEurosInput", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["1234.56", 123456],
    ["1.234", 123400],
    ["12.5", 1250],
    ["12.500,00 €", 1250000],
    ["1 234,5", 123450],
    ["0,99", 99],
    ["1,234.56", 123456],
  ])("«%s» → %i céntimos", (input, cents) => {
    expect(parseEurosInput(input)).toBe(cents);
  });

  it.each(["", "abc", "12,345", "1.2.3,4", "-5", "12,3,4"])("rechaza «%s»", (input) => {
    expect(parseEurosInput(input)).toBeNull();
  });
});

describe("céntimos ↔ decimal", () => {
  it("convierte sin errores de coma flotante", () => {
    expect(toCents("0.1")).toBe(10);
    expect(toCents(19.99)).toBe(1999);
    expect(centsToDecimal(123456)).toBe("1234.56");
    expect(centsToDecimal(5)).toBe("0.05");
  });
});

describe("comisión (debe coincidir con round(base * rate, 2) de Postgres)", () => {
  it.each([
    [1200050, 0.05, 60003], // 600,025 → 600,03 (redondeo «alejándose del cero»)
    [845050, 0.05, 42253],  // 422,525 → 422,53
    [940000, 0.05, 47000],
    [2390000, 0.06, 143400],
    [333, 0.05, 17],        // 0,1665 → 0,17
    [100, 0.055, 6],        // 0,055 → 0,06
    [1, 0.05, 0],
  ])("base %i céntimos × %d = %i céntimos", (base, rate, expected) => {
    expect(commissionCents(base, rate)).toBe(expected);
  });

  it("rechaza bases y porcentajes no válidos", () => {
    expect(() => commissionCents(0, 0.05)).toThrow();
    expect(() => commissionCents(100, 1)).toThrow();
    expect(() => commissionCents(10.5, 0.05)).toThrow();
  });

  it("muestra el porcentaje en español", () => {
    expect(formatRate(0.05)).toBe("5 %");
    expect(formatRate("0.0450")).toBe("4,5 %");
  });
});
