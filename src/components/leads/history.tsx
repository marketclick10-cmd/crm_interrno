import { formatDateTime } from "@/lib/domain/dates";
import { formatEuros } from "@/lib/domain";
import {
  DISCARD_REASON_LABEL, REJECTION_REASON_LABEL, STATUS_LABEL, SOURCE_LABEL,
  type DiscardReason, type RejectionReason, type LeadSource,
} from "@/lib/domain/lead-status";
import type { LeadDetail } from "@/lib/data/leads";

type Event = LeadDetail["events"][number];

function reasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return (
    DISCARD_REASON_LABEL[reason as DiscardReason] ??
    REJECTION_REASON_LABEL[reason as RejectionReason] ??
    reason
  );
}

function describe(e: Event): string {
  const m = (e.metadata ?? {}) as Record<string, unknown>;
  switch (e.event_type) {
    case "creado":
      return `Lead recibido (${SOURCE_LABEL[m.source as LeadSource] ?? "origen desconocido"})`;
    case "cambio_estado":
    case "correccion_admin":
      return `${e.from_status ? STATUS_LABEL[e.from_status] : "—"} → ${e.to_status ? STATUS_LABEL[e.to_status] : "—"}`;
    case "nota":
      return "Nota";
    case "presupuesto_creado":
      return `Presupuesto añadido: ${formatEuros(Number(m.amount_net ?? 0))}`;
    case "presupuesto_aceptado":
      return `Presupuesto aceptado: ${formatEuros(Number(m.amount_net ?? 0))}${m.in_attribution_window === false ? " (fuera de la ventana de atribución)" : ""}`;
    case "presupuesto_rechazado":
      return "Presupuesto rechazado";
    case "presupuesto_modificado":
      return `Importe cambiado: ${formatEuros(Number(m.from ?? 0))} → ${formatEuros(Number(m.to ?? 0))}`;
    case "duplicado_detectado":
      return "Detectado como duplicado de un lead anterior";
    case "contacto_repetido":
      return "Esta persona ha vuelto a rellenar el formulario";
    case "aviso_enviado":
      return "Aviso enviado";
    case "recordatorio":
      return "Recordatorio enviado";
    case "anonimizado":
      return "Datos personales suprimidos";
    default:
      return e.event_type;
  }
}

function actor(e: Event): string {
  if (e.actor_kind === "sistema") return "Sistema";
  if (e.actor_kind === "agencia") return "Construye Digital";
  return e.profiles?.full_name || e.profiles?.email || "Empresa";
}

/** Historial inmutable del lead, del más reciente al más antiguo. */
export function History({ events }: { events: Event[] }) {
  return (
    <ol className="relative space-y-4 border-l border-stone-200 pl-4">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-stone-400 ring-4 ring-white" />
          <p className="text-sm font-medium text-stone-900">
            {describe(e)}
            {e.event_type === "correccion_admin" ? <span className="ml-1 text-xs text-brand-700">(corrección de la agencia)</span> : null}
          </p>
          {reasonLabel(e.reason) ? <p className="text-sm text-stone-700">Motivo: {reasonLabel(e.reason)}</p> : null}
          {e.note ? <p className="whitespace-pre-wrap text-sm text-stone-700">{e.note}</p> : null}
          <p className="text-xs text-stone-500">{formatDateTime(e.created_at)} · {actor(e)}</p>
        </li>
      ))}
    </ol>
  );
}
