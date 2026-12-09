import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gestiona Equipo",
  description: "Control de minutos, marcador y goles para entrenadores de fútbol base.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
