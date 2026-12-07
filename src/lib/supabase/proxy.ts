import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/auth", "/aviso-legal", "/privacidad", "/api/meta", "/api/cal", "/api/cron"];

/**
 * Refresca la sesión de Supabase en cada petición y manda al login a quien no la tenga.
 * La autorización real (agencia / empresa) se comprueba en cada página y acción.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // No meter código entre createServerClient y getClaims: puede cerrar sesiones al azar.
  let { data, error } = await supabase.auth.getClaims();
  // Un fallo de red momentáneo al renovar la sesión no debe mandar a nadie al login: se reintenta una vez.
  if (error && isAuthRetryableFetchError(error)) {
    ({ data, error } = await supabase.auth.getClaims());
  }
  const isLoggedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = path === "/" ? false : PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (!isLoggedIn && !isPublic && error && isAuthRetryableFetchError(error) && hasSessionCookie) {
    // Hay sesión pero no se ha podido comprobar (red): se pide recargar en vez de cerrar la sesión.
    console.warn("[auth] no se pudo comprobar la sesión", path, error.message);
    return new NextResponse(SESSION_CHECK_FAILED_HTML, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "retry-after": "5", "cache-control": "no-store" },
    });
  }

  if (!isLoggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  return response;
}

const SESSION_CHECK_FAILED_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Un momento</title><meta http-equiv="refresh" content="5"></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 16px;color:#1c1917;background:#fafaf9">
<h1 style="font-size:1.25rem">No hemos podido comprobar tu sesión</h1>
<p>Ha fallado la conexión un momento. Tu sesión sigue abierta: la página se recargará sola en unos segundos.</p>
<p><a href="" style="color:#b45309">Recargar ahora</a></p></body></html>`;
