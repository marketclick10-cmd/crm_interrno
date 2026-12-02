import type { ActionState } from "@/lib/actions/result";
import { cn } from "./cn";

export function FormMessage({ state }: { state: ActionState }) {
  if (!state?.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={cn(
        "rounded-xl px-3 py-2 text-sm",
        state.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800",
      )}
    >
      {state.message}
    </p>
  );
}
