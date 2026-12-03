import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;

/** Marca guardada en los metadatos del usuario al crear la contraseña desde «Mi cuenta». */
export function hasPassword(metadata: Record<string, unknown> | undefined | null): boolean {
  return metadata?.password_set === true;
}

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      .max(72, "La contraseña es demasiado larga (máximo 72 caracteres)."),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Las dos contraseñas no coinciden." });
