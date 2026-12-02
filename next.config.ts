import type { NextConfig } from "next";

// Cabeceras de seguridad comunes a toda la app.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Todas las pantallas son privadas y dependen de la sesión: se renderizan en
  // cada petición. Cache Components no aporta nada aquí y complica el
  // despliegue en Cloudflare, así que se deja desactivado.
  cacheComponents: false,
  poweredByHeader: false,
  typedRoutes: true,
  experimental: {
    // Importación de CSV del Centro de clientes potenciales de Meta.
    serverActions: { bodySizeLimit: "5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

