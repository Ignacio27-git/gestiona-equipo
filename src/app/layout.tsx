import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";

import { PwaRegistrar } from "@/app/_pwa/PwaRegistrar";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gestiona Equipo",
  description: "Control de minutos, marcador y goles para entrenadores de fútbol base.",
};

// theme-color values mirror --board in globals.css (asserted by globals.contrast.test.ts).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1626" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Only the latin subset is preloaded; latin-ext loads on demand through unicode-range.
  preload("/fonts/archivo-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
