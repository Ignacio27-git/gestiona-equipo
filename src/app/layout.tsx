import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";

import { PwaRegistrar } from "@/app/_pwa/PwaRegistrar";
import { splashStartupImages } from "@/app/_pwa/splash-screens";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gestiona Equipo",
  description: "Control de minutos, marcador y goles para entrenadores de fútbol base.",
  // Installed on iOS the app opens standalone with its own launch screens (D-48); the status bar floats over the
  // content, so globals.css pads the body with the safe-area insets.
  appleWebApp: {
    capable: true,
    title: "Gestiona Equipo",
    statusBarStyle: "black-translucent",
    startupImage: splashStartupImages(),
  },
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "any" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
