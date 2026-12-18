import { describe, expect, it } from "vitest";

import { SPLASH_DEVICES, splashImages, splashStartupImages } from "@/app/_pwa/splash-screens";

describe("iOS splash screens (R-PI-5)", () => {
  it("covers the twelve iPhone sizes of the design, portrait and landscape", () => {
    expect(SPLASH_DEVICES).toHaveLength(12);
    expect(splashImages()).toHaveLength(24);
  });

  it("names a portrait image after its pixel size and a landscape one with the axes swapped", () => {
    const images = splashImages();
    const portrait = images.find((image) => image.url === "/splash/1170x2532-portrait.png");
    const landscape = images.find((image) => image.url === "/splash/2532x1170-landscape.png");
    expect(portrait).toMatchObject({ pixelWidth: 1170, pixelHeight: 2532, orientation: "portrait" });
    expect(landscape).toMatchObject({ pixelWidth: 2532, pixelHeight: 1170, orientation: "landscape" });
  });

  it("never repeats a file name", () => {
    const urls = splashImages().map((image) => image.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("matches a device by CSS size, pixel ratio and orientation", () => {
    const images = splashImages();
    expect(images.find((image) => image.url === "/splash/1170x2532-portrait.png")?.media).toBe(
      "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
    );
    expect(images.find((image) => image.url === "/splash/1792x828-landscape.png")?.media).toBe(
      "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: landscape)",
    );
  });

  it("tells the two 414x896 phones apart by pixel ratio", () => {
    const urls = splashImages().map((image) => image.url);
    expect(urls).toContain("/splash/1242x2688-portrait.png");
    expect(urls).toContain("/splash/828x1792-portrait.png");
  });

  it("exposes the metadata shape used by the root layout", () => {
    const startup = splashStartupImages();
    expect(startup).toHaveLength(24);
    const [first] = splashImages();
    expect(startup[0]).toEqual({ url: first?.url, media: first?.media });
    expect(Object.keys(startup[0] ?? {}).sort()).toEqual(["media", "url"]);
  });
});
