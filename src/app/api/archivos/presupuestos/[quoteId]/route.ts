import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Descarga de un presupuesto: se comprueba con la sesión (RLS) que el usuario puede
 * ver el presupuesto y se redirige a una URL firmada que caduca en 60 segundos.
 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/archivos/presupuestos/[quoteId]">) {
  const { quoteId } = await ctx.params;
  const supabase = await createClient();
  const { data: quote } = await supabase
    .from("quotes")
    .select("id, company_id, file_path")
    .eq("id", quoteId)
    .maybeSingle();
  if (!quote?.file_path) return new NextResponse("No encontrado", { status: 404 });

  await supabase.rpc("audit_access", {
    p_action: "quote.file_view", p_entity_type: "quote", p_entity_id: quote.id, p_company_id: quote.company_id,
  });

  const { data, error } = await createAdminClient().storage.from("presupuestos").createSignedUrl(quote.file_path, 60);
  if (error || !data) return new NextResponse("Archivo no disponible", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
