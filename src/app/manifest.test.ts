import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";

describe("web app manifest (R-PI-1, R-PI-2)", () => {
  it("names the app and starts it on the team list, standalone", () => {
    const result = manifest();
    expect(result).toMatchObject({
      name: "Gestiona Equipo",
      short_name: "Gestiona Equipo",
      start_url: "/equipos",
      scope: "/",
      display: "standalone",
      lang: "es",
      theme_color: "#0d1626",
      background_color: "#0d1626",
    });
  });

  it("leaves the orientation free", () => {
    expect(manifest()).not.toHaveProperty("orientation");
  });

  it("lists the 192, 512 and maskable 512 PNG icons", () => {
    expect(manifest().icons).toEqual([
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ]);
  });

  it("offers no install prompt hints of its own", () => {
    expect(manifest()).not.toHaveProperty("prefer_related_applications");
  });
});
