import { describe, expect, it, vi } from "vitest";

vi.mock("react-dom", async (importOriginal) => ({ ...(await importOriginal<typeof import("react-dom")>()), preload: vi.fn() }));
vi.mock("@/app/_pwa/PwaRegistrar", () => ({ PwaRegistrar: () => null }));

import { metadata, viewport } from "@/app/layout";
import { splashImages } from "@/app/_pwa/splash-screens";

describe("root layout metadata for iOS standalone (R-PI-3, R-PI-5)", () => {
  it("is a titled web app with a translucent status bar", () => {
    expect(metadata.appleWebApp).toMatchObject({
      capable: true,
      title: "Gestiona Equipo",
      statusBarStyle: "black-translucent",
    });
  });

  it("points the apple touch icon and favicon at the generated files", () => {
    expect(metadata.icons).toEqual({
      icon: [{ url: "/favicon.ico", sizes: "any" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    });
  });

  it("declares one startup image per splash file, each with its media query", () => {
    const startup = (metadata.appleWebApp as { startupImage: { url: string; media: string }[] }).startupImage;
    expect(startup).toHaveLength(24);
    expect(startup.map((image) => image.url)).toEqual(splashImages().map((image) => image.url));
    expect(startup.every((image) => image.media.includes("device-width") && image.media.includes("orientation"))).toBe(true);
  });

  it("keeps the content under the notch so the insets can pad it back", () => {
    expect(viewport.viewportFit).toBe("cover");
  });
});
