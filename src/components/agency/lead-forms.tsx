"use client";
import { useActionState, useState, useTransition } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { createManualLead, importCsvLeads, updateLeadContact, type ImportSummary } from "@/lib/actions/leads-admin";
import { decodeCsvBuffer, parseMetaCsv, type CsvParseResult } from "@/lib/meta/csv-import";
import { normalizePhone, formatPhone } from "@/lib/domain/phone";
import { formatDateTime } from "@/lib/domain/dates";

type Company = { id: string; trade_name: string };

function CompanySelect({ companies, defaultValue, errors }: { companies: Company[]; defaultValue?: string; errors?: string[] }) {
  return (
    <Field label="Empresa *" htmlFor="company_id" errors={errors}>
      <Select id="company_id" name="company_id" required defaultValue={defaultValue ?? ""}>
        <option value="" disabled>Elige la empresa</option>
        {companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name}</option>)}
      </Select>
    </Field>
  );
}

export function ManualLeadForm({ companies, defaultCompany }: { companies: Company[]; defaultCompany?: string }) {
  const [state, action] = useActionState(createManualLead, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <CompanySelect companies={companies} defaultValue={defaultCompany} errors={e.company_id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre y apellidos *" htmlFor="full_name" errors={e.full_name}><Input id="full_name" name="full_name" required /></Field>
        <Field label="Teléfono *" htmlFor="phone" errors={e.phone}><Input id="phone" name="phone" type="tel" required /></Field>
        <Field label="Email" htmlFor="email" errors={e.email}><Input id="email" name="email" type="email" /></Field>
        <Field label="Municipio" htmlFor="municipality" errors={e.municipality}><Input id="municipality" name="municipality" /></Field>
        <Field label="Código postal" htmlFor="postal_code" errors={e.postal_code}><Input id="postal_code" name="postal_code" inputMode="numeric" /></Field>
        <Field label="Campaña" htmlFor="campaign_name" errors={e.campaign_name} hint="De qué anuncio o campaña viene. Vacío = «Sin campaña».">
          <Input id="campaign_name" name="campaign_name" maxLength={120} />
        </Field>
      </div>
      <Field label="¿Qué necesita?" htmlFor="need"><Textarea id="need" name="need" rows={3} /></Field>
      <p className="text-xs text-stone-500">Queda registrado como «Alta manual» y se avisa al reformista (los avisos por email llegan en la Fase 4).</p>
      <SubmitButton size="lg">Crear lead</SubmitButton>
    </form>
  );
}

export function CsvImport({ companies, defaultCompany }: { companies: Company[]; defaultCompany?: string }) {
  const [companyId, setCompanyId] = useState(defaultCompany ?? "");
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; summary?: ImportSummary } | null>(null);
  const [pending, startTransition] = useTransition();

  async function onFile(file: File | undefined) {
    setResult(null);
    setParsed(null);
    if (!file) return;
    setFileName(file.name);
    const text = decodeCsvBuffer(await file.arrayBuffer());
    setParsed(parseMetaCsv(text));
  }

  function onImport() {
    if (!parsed || !companyId) return;
    startTransition(async () => setResult(await importCsvLeads(companyId, JSON.stringify(parsed.rows))));
  }

  const invalidPhones = parsed?.rows.filter((r) => !normalizePhone(r.phone_raw) && !r.email).length ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Empresa *" htmlFor="csv_company">
          <Select id="csv_company" value={companyId} onChange={(e) => setCompanyId(e.target.value)} required>
            <option value="" disabled>Elige la empresa</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name}</option>)}
          </Select>
        </Field>
        <Field label="Archivo CSV de Meta *" htmlFor="csv_file" hint="Centro de clientes potenciales → Descargar. También vale la exportación de Ads Manager.">
          <Input id="csv_file" type="file" accept=".csv,.tsv,text/csv,text/plain" className="h-auto py-2"
            onChange={(e) => onFile(e.target.files?.[0])} />
        </Field>
      </div>

      {parsed ? (
        <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
          <p className="font-semibold">{fileName}: {parsed.rows.length} leads encontrados</p>
          {parsed.errors.length ? <ul className="text-sm text-rose-700">{parsed.errors.map((er) => <li key={er}>{er}</li>)}</ul> : null}
          {parsed.answerColumns.length ? (
            <p className="text-sm text-stone-600">Se guardarán como respuestas del formulario: {parsed.answerColumns.join(", ")}</p>
          ) : null}
          {invalidPhones ? <p className="text-sm text-amber-800">{invalidPhones} filas sin teléfono ni email válidos no se importarán.</p> : null}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase text-stone-500">
                <tr><th className="py-1 pr-3">Fecha Meta</th><th className="pr-3">Nombre</th><th className="pr-3">Teléfono</th><th className="pr-3">Email</th><th>ID Meta</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {parsed.rows.slice(0, 8).map((r, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-3">{r.external_created_at ? formatDateTime(r.external_created_at) : "—"}</td>
                    <td className="pr-3">{r.full_name ?? "—"}</td>
                    <td className="pr-3">{formatPhone(normalizePhone(r.phone_raw)) || <span className="text-rose-700">{r.phone_raw ?? "—"}</span>}</td>
                    <td className="pr-3">{r.email ?? "—"}</td>
                    <td className="font-mono text-xs">{r.external_id ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {parsed.rows.length > 8 ? <p className="mt-1 text-xs text-stone-500">… y {parsed.rows.length - 8} más.</p> : null}
          </div>
          <p className="text-xs text-stone-500">Los leads con el mismo ID de Meta que ya existan no se duplican. No se envían avisos al reformista por leads importados.</p>
          <Button onClick={onImport} disabled={pending || !companyId || parsed.rows.length === 0} size="lg">
            {pending ? "Importando…" : `Importar ${parsed.rows.length} leads`}
          </Button>
        </div>
      ) : null}

      {result ? (
        <div className="space-y-2">
          <FormMessage state={{ ok: result.ok, message: result.message }} />
          {result.summary?.failed.length ? (
            <ul className="text-sm text-rose-700">
              {result.summary.failed.slice(0, 20).map((f) => <li key={f.row}>Fila {f.row}: {f.reason}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function LeadContactForm({ lead }: {
  lead: { id: string; full_name: string | null; phone_e164: string | null; email: string | null; municipality: string | null; postal_code: string | null };
}) {
  const [state, action] = useActionState(updateLeadContact, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={lead.id} />
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="c_full_name" errors={e.full_name}><Input id="c_full_name" name="full_name" defaultValue={lead.full_name ?? ""} required /></Field>
        <Field label="Teléfono" htmlFor="c_phone" errors={e.phone}><Input id="c_phone" name="phone" defaultValue={lead.phone_e164 ?? ""} /></Field>
        <Field label="Email" htmlFor="c_email" errors={e.email}><Input id="c_email" name="email" defaultValue={lead.email ?? ""} /></Field>
        <Field label="Municipio" htmlFor="c_municipality"><Input id="c_municipality" name="municipality" defaultValue={lead.municipality ?? ""} /></Field>
        <Field label="Código postal" htmlFor="c_postal_code"><Input id="c_postal_code" name="postal_code" defaultValue={lead.postal_code ?? ""} /></Field>
      </div>
      <SubmitButton size="sm" variant="secondary">Guardar corrección</SubmitButton>
    </form>
  );
}
