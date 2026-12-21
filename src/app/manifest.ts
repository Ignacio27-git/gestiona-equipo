import type { MetadataRoute } from "next";

// Same colour as --board in dark mode (globals.css): the splash and the title bar blend with the app.
const BOARD = "#0d1626";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gestiona Equipo",
    short_name: "Gestiona Equipo",
    description: "Control de minutos, marcador y goles para entrenadores de fútbol base.",
    start_url: "/equipos",
    scope: "/",
    display: "standalone",
    lang: "es",
    theme_color: BOARD,
    background_color: BOARD,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
