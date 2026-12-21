/**
 * iPhone launch screens (R-PI-5). Safari picks the `apple-touch-startup-image` whose media query matches the device,
 * so the list names each phone by CSS size and pixel ratio. scripts/pwa-assets/generate.ts renders one PNG per entry.
 */
export type SplashDevice = { width: number; height: number; ratio: number };

export type SplashImage = {
  url: string;
  media: string;
  pixelWidth: number;
  pixelHeight: number;
  orientation: "portrait" | "landscape";
};

export const SPLASH_DEVICES: readonly SplashDevice[] = [
  { width: 440, height: 956, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 375, height: 812, ratio: 3 },
  { width: 414, height: 896, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 736, ratio: 3 },
  { width: 375, height: 667, ratio: 2 },
];

export const SPLASH_BACKGROUND = "#0d1626";

function image(device: SplashDevice, orientation: SplashImage["orientation"]): SplashImage {
  const portraitWidth = device.width * device.ratio;
  const portraitHeight = device.height * device.ratio;
  const portrait = orientation === "portrait";
  const pixelWidth = portrait ? portraitWidth : portraitHeight;
  const pixelHeight = portrait ? portraitHeight : portraitWidth;
  return {
    url: `/splash/${pixelWidth}x${pixelHeight}-${orientation}.png`,
    media: `(device-width: ${device.width}px) and (device-height: ${device.height}px) and (-webkit-device-pixel-ratio: ${device.ratio}) and (orientation: ${orientation})`,
    pixelWidth,
    pixelHeight,
    orientation,
  };
}

export function splashImages(): SplashImage[] {
  return SPLASH_DEVICES.flatMap((device) => [image(device, "portrait"), image(device, "landscape")]);
}

/** The `{ url, media }` pairs Next.js turns into `apple-touch-startup-image` links. */
export function splashStartupImages(): { url: string; media: string }[] {
  return splashImages().map(({ url, media }) => ({ url, media }));
}
