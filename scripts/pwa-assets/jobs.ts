import { splashImages } from "@/app/_pwa/splash-screens";

/** One PNG to render: `markHeight` is the height of the mark as a fraction of the shorter canvas side. */
export type AssetJob = { output: string; width: number; height: number; markHeight: number };

/** Sizes packed into public/favicon.ico (PNG-in-ICO). */
export const ICO_SIZES = [32, 48] as const;

// The maskable icon keeps the mark inside the central safe zone (80% circle), so it is drawn smaller than the plain one.
const PLAIN_MARK = 0.68;
const MASKABLE_MARK = 0.56;
const SPLASH_MARK = 0.3;

export const ICON_JOBS: readonly AssetJob[] = [
  { output: "public/icons/icon-192.png", width: 192, height: 192, markHeight: PLAIN_MARK },
  { output: "public/icons/icon-512.png", width: 512, height: 512, markHeight: PLAIN_MARK },
  { output: "public/icons/icon-maskable-512.png", width: 512, height: 512, markHeight: MASKABLE_MARK },
  { output: "public/icons/apple-touch-icon.png", width: 180, height: 180, markHeight: PLAIN_MARK },
];

export function assetJobs(): AssetJob[] {
  return [
    ...ICON_JOBS,
    ...splashImages().map((image) => ({
      output: `public${image.url}`,
      width: image.pixelWidth,
      height: image.pixelHeight,
      markHeight: SPLASH_MARK,
    })),
  ];
}
