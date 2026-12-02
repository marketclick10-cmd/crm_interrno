import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Panel · Construye Digital", template: "%s · Construye Digital" },
  description: "Gestión de clientes potenciales y comisiones",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ea580c",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-ES" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
