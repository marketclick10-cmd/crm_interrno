import { describe, expect, it } from "vitest";
import { hasPassword, newPasswordSchema } from "@/lib/auth/password";

describe("contraseña", () => {
  it("solo cuenta como creada si la marca es exactamente true", () => {
    expect(hasPassword({ password_set: true })).toBe(true);
    expect(hasPassword({ password_set: "true" })).toBe(false);
    expect(hasPassword({})).toBe(false);
    expect(hasPassword(undefined)).toBe(false);
    expect(hasPassword(null)).toBe(false);
  });

  it("exige al menos 8 caracteres", () => {
    const r = newPasswordSchema.safeParse({ password: "1234567", confirm: "1234567" });
    expect(r.success).toBe(false);
  });

  it("exige que las dos coincidan", () => {
    const r = newPasswordSchema.safeParse({ password: "reformas2026", confirm: "reformas2027" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(["confirm"]);
  });

  it("acepta una contraseña válida", () => {
    expect(newPasswordSchema.safeParse({ password: "reformas2026", confirm: "reformas2026" }).success).toBe(true);
  });
});
