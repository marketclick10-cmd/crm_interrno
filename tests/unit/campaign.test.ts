import { describe, expect, it } from "vitest";
import { campaignLabel, normalizeCampaign } from "@/lib/domain/campaign";

describe("campaña", () => {
  it("etiqueta: vacío o null → «Sin campaña»", () => {
    expect(campaignLabel(null)).toBe("Sin campaña");
    expect(campaignLabel("  ")).toBe("Sin campaña");
    expect(campaignLabel("Reformas")).toBe("Reformas");
  });
  it("normaliza lo que escribe la agencia", () => {
    expect(normalizeCampaign("  Cocinas   enero ")).toBe("Cocinas enero");
    expect(normalizeCampaign("")).toBeNull();
    expect(normalizeCampaign(null)).toBeNull();
    expect(normalizeCampaign("x".repeat(121))).toEqual({ error: "Máximo 120 caracteres" });
  });
});
