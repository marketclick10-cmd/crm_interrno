import type { PostgrestError } from "@supabase/supabase-js";
import type { z } from "zod";

/** Resultado estándar de una Server Action usada con useActionState. */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Datos extra que la pantalla necesita (p. ej. id creado). */
  data?: Record<string, unknown>;
} | null;

export const ok = (message?: string, data?: Record<string, unknown>): ActionState => ({ ok: true, message, data });
export const fail = (message: string, fieldErrors?: Record<string, string[] | undefined>): ActionState => ({
  ok: false,
  message,
  fieldErrors,
});

export function fromZodError(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fail("Revisa los campos marcados.", fieldErrors);
}

/**
 * Traduce errores de Postgres a mensajes para la persona usuaria.
 * Las funciones de la base de datos ya lanzan sus mensajes en español (código P0001).
 */
export function dbErrorMessage(error: Pick<PostgrestError, "code" | "message">): string {
  switch (error.code) {
    case "P0001":
    case "22023":
      return error.message;
    case "P0002":
      return "No se ha encontrado o no tienes acceso.";
    case "42501":
      return "No tienes permiso para hacer esto.";
    case "23505":
      return "Ya existe un registro con esos datos.";
    case "23514":
      return "Algún dato no cumple las reglas. Revísalo.";
    default:
      console.error("[db]", error.code, error.message);
      return "Ha ocurrido un error. Inténtalo de nuevo en unos segundos.";
  }
}
