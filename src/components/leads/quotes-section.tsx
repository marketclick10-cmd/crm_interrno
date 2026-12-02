"use client";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonAnchor } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormMessage } from "@/components/ui/form-message";
import { acceptQuote, attachQuoteFile, createQuote, rejectQuote, updateQuoteAmount } from "@/lib/actions/leads";
import { formatEuros, formatRate } from "@/lib/domain";
import { formatDate } from "@/lib/domain/dates";
import type { ActionState } from "@/lib/actions/result";
import { uploadQuoteFile } from "./upload";

export interface QuoteView {
  id: string;
  label: string;
  amount_net: number;
  sent_on: string;
  status: "enviado" | "aceptado" | "rechazado";
  accepted_on: string | null;
  rejected_on: string | null;
  file_name: string | null;
  has_file: boolean;
  file_purged: boolean;
  commission: { rate: number; amount: number; voided: boolean; settled: boolean } | null;
  outside_window: boolean;
}

const QUOTE_TONE = { enviado: "tone-amber", aceptado: "tone-green", rechazado: "tone-red" } as const;
const QUOTE_LABEL = { enviado: "Enviado", aceptado: "Aceptado", rechazado: "Rechazado" } as const;
const FILE_ACCEPT = "application/pdf,image/*";

export function QuotesSection({
  leadId, quotes, canEdit, isAgency, today,
}: {
  leadId: string;
  quotes: QuoteView[];
  canEdit: boolean;
  isAgency: boolean;
  today: string;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-3">
      {quotes.length === 0 && !adding ? <p className="text-sm text-stone-600">Todavía no hay presupuestos.</p> : null}
      {quotes.map((q) => (
        <QuoteCard key={q.id} leadId={leadId} quote={q} canEdit={canEdit} isAgency={isAgency} today={today} />
      ))}
      {canEdit ? (
        adding ? (
          <NewQuoteForm leadId={leadId} today={today} onDone={() => setAdding(false)} />
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setAdding(true)}>+ Añadir presupuesto</Button>
        )
      ) : null}
    </div>
  );
}

function NewQuoteForm({ leadId, today, onDone }: { leadId: string; today: string; onDone: () => void }) {
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    startTransition(async () => {
      const created = await createQuote(null, fd);
      if (!created?.ok) return setState(created);
      if (file instanceof File && file.size > 0) {
        try {
          const up = await uploadQuoteFile(String(created.data?.quoteId), file);
          const attached = await attachQuoteFile({
            quoteId: String(created.data?.quoteId), leadId, filePath: up.path, fileName: up.name, fileMime: up.mime, fileSize: up.size,
          });
          if (!attached?.ok) return setState(attached);
        } catch (err) {
          return setState({ ok: false, message: `Presupuesto guardado, pero el archivo no se subió: ${(err as Error).message}` });
        }
      }
      setState(created);
      onDone();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <input type="hidden" name="leadId" value={leadId} />
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Importe sin IVA (€)" htmlFor="amount" errors={state?.fieldErrors?.amount}>
          <Input id="amount" name="amount" inputMode="decimal" required placeholder="12.500,00" autoComplete="off" />
        </Field>
        <Field label="Fecha de envío" htmlFor="sentOn" errors={state?.fieldErrors?.sentOn}>
          <Input id="sentOn" name="sentOn" type="date" required defaultValue={today} max={today} />
        </Field>
      </div>
      <Field label="Concepto" htmlFor="label" hint="Ej.: Reforma de baño, Ampliación: armarios">
        <Input id="label" name="label" placeholder="Presupuesto" maxLength={120} />
      </Field>
      <Field label="Archivo (opcional ahora, obligatorio al aceptar)" htmlFor="file">
        <Input id="file" name="file" type="file" accept={FILE_ACCEPT} className="h-auto py-2" />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={pending}>{pending ? "Guardando…" : "Guardar presupuesto"}</Button>
        <Button variant="ghost" onClick={onDone}>Cancelar</Button>
      </div>
    </form>
  );
}

function QuoteCard({ leadId, quote, canEdit, isAgency, today }: {
  leadId: string; quote: QuoteView; canEdit: boolean; isAgency: boolean; today: string;
}) {
  const [mode, setMode] = useState<"accept" | "reject" | "amount" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const done = (message?: string) => {
    setMode(null);
    setNotice(message ?? null);
  };
  return (
    <div className="rounded-xl p-3 ring-1 ring-stone-200">
      {notice ? <div className="mb-2"><FormMessage state={{ ok: true, message: notice }} /></div> : null}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{quote.label}</p>
          <p className="text-lg font-bold">{formatEuros(quote.amount_net)} <span className="text-xs font-normal text-stone-500">sin IVA</span></p>
        </div>
        <Badge className={QUOTE_TONE[quote.status]}>{QUOTE_LABEL[quote.status]}</Badge>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm text-stone-600">
        <dt>Enviado</dt><dd>{formatDate(quote.sent_on)}</dd>
        {quote.accepted_on ? (<><dt>Aceptado</dt><dd>{formatDate(quote.accepted_on)}</dd></>) : null}
        {quote.rejected_on ? (<><dt>Rechazado</dt><dd>{formatDate(quote.rejected_on)}</dd></>) : null}
        {quote.commission ? (
          <>
            <dt>Comisión ({formatRate(quote.commission.rate)})</dt>
            <dd className={quote.commission.voided ? "line-through" : "font-semibold text-stone-900"}>
              {formatEuros(quote.commission.amount)}{quote.commission.voided ? " (anulada)" : ""}
            </dd>
          </>
        ) : null}
      </dl>
      {quote.outside_window ? (
        <p className="mt-2 text-xs text-stone-500">Aceptado fuera de la ventana de atribución: no genera comisión.</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {quote.has_file ? (
          <ButtonAnchor variant="secondary" size="sm" href={`/api/archivos/presupuestos/${quote.id}`} target="_blank" rel="noopener">
            Ver archivo
          </ButtonAnchor>
        ) : quote.file_purged ? (
          <span className="text-xs text-stone-500">Archivo eliminado por protección de datos</span>
        ) : null}
        {canEdit && quote.status !== "aceptado" ? (
          <>
            <Button size="sm" variant="success" onClick={() => setMode(mode === "accept" ? null : "accept")}>Marcar aceptado</Button>
            {quote.status === "enviado" ? (
              <Button size="sm" variant="secondary" onClick={() => setMode(mode === "reject" ? null : "reject")}>Rechazado</Button>
            ) : null}
          </>
        ) : null}
        {canEdit && (quote.status === "enviado" || isAgency) ? (
          <Button size="sm" variant="ghost" onClick={() => setMode(mode === "amount" ? null : "amount")}>Corregir importe</Button>
        ) : null}
      </div>
      {mode === "accept" ? <AcceptForm leadId={leadId} quote={quote} today={today} onDone={done} /> : null}
      {mode === "reject" ? <RejectForm leadId={leadId} quoteId={quote.id} onDone={done} /> : null}
      {mode === "amount" ? <AmountForm leadId={leadId} quote={quote} onDone={done} /> : null}
    </div>
  );
}

function AcceptForm({ leadId, quote, today, onDone }: { leadId: string; quote: QuoteView; today: string; onDone: (message?: string) => void }) {
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    fd.delete("file");
    startTransition(async () => {
      if (file instanceof File && file.size > 0) {
        try {
          const up = await uploadQuoteFile(quote.id, file);
          fd.set("filePath", up.path);
          fd.set("fileName", up.name);
          fd.set("fileMime", up.mime);
          fd.set("fileSize", String(up.size));
        } catch (err) {
          return setState({ ok: false, message: (err as Error).message });
        }
      } else if (!quote.has_file) {
        return setState({ ok: false, message: "Sube el presupuesto aceptado (PDF o foto)." });
      }
      const result = await acceptQuote(null, fd);
      if (result?.ok) onDone(result.message);
      else setState(result);
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
      <input type="hidden" name="leadId" value={leadId} />
      <input type="hidden" name="quoteId" value={quote.id} />
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Fecha de aceptación" htmlFor={`acceptedOn-${quote.id}`} errors={state?.fieldErrors?.acceptedOn}>
          <Input id={`acceptedOn-${quote.id}`} name="acceptedOn" type="date" required defaultValue={today} max={today} />
        </Field>
        <Field label="Importe final sin IVA (€)" htmlFor={`amount-${quote.id}`} errors={state?.fieldErrors?.amount}>
          <Input id={`amount-${quote.id}`} name="amount" inputMode="decimal"
            defaultValue={formatEuros(quote.amount_net).replace(/\s?€/, "")} required />
        </Field>
      </div>
      <Field
        label={quote.has_file ? "Presupuesto aceptado (opcional: ya hay un archivo)" : "Presupuesto aceptado (PDF o foto) *"}
        htmlFor={`file-${quote.id}`} hint="Puedes hacer una foto del presupuesto firmado con el móvil."
      >
        <Input id={`file-${quote.id}`} name="file" type="file" accept={FILE_ACCEPT} capture="environment"
          required={!quote.has_file} className="h-auto py-2" />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" variant="success" className="flex-1" disabled={pending}>{pending ? "Guardando…" : "Confirmar aceptación"}</Button>
        <Button variant="ghost" onClick={() => onDone()}>Cancelar</Button>
      </div>
    </form>
  );
}

function RejectForm({ leadId, quoteId, onDone }: { leadId: string; quoteId: string; onDone: (message?: string) => void }) {
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await rejectQuote(prev, fd);
    if (result?.ok) onDone(result.message);
    return result;
  }, null);
  return (
    <form action={action} className="mt-3 space-y-3 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
      <input type="hidden" name="leadId" value={leadId} />
      <input type="hidden" name="quoteId" value={quoteId} />
      <FormMessage state={state} />
      <Field label="Comentario (opcional)" htmlFor={`reject-${quoteId}`}>
        <Textarea id={`reject-${quoteId}`} name="note" rows={2} />
      </Field>
      <p className="text-xs text-stone-600">Esto marca el presupuesto. Si el cliente no va a hacer la obra, cambia también el estado del lead a «Rechazado».</p>
      <SubmitButton variant="danger" size="sm">Marcar rechazado</SubmitButton>
    </form>
  );
}

function AmountForm({ leadId, quote, onDone }: { leadId: string; quote: QuoteView; onDone: (message?: string) => void }) {
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await updateQuoteAmount(prev, fd);
    if (result?.ok) onDone(result.message);
    return result;
  }, null);
  return (
    <form action={action} className="mt-3 space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <input type="hidden" name="leadId" value={leadId} />
      <input type="hidden" name="quoteId" value={quote.id} />
      <FormMessage state={state} />
      <Field label="Nuevo importe sin IVA (€)" htmlFor={`newamount-${quote.id}`} errors={state?.fieldErrors?.amount}>
        <Input id={`newamount-${quote.id}`} name="amount" inputMode="decimal" required />
      </Field>
      <Field label="Motivo del cambio" htmlFor={`reason-${quote.id}`} errors={state?.fieldErrors?.reason}>
        <Input id={`reason-${quote.id}`} name="reason" required maxLength={500} />
      </Field>
      <SubmitButton size="sm">Guardar importe</SubmitButton>
    </form>
  );
}
