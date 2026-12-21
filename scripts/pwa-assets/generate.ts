import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { SPLASH_BACKGROUND } from "@/app/_pwa/splash-screens";

import { buildIco } from "./ico";
import { ICO_SIZES, assetJobs, type AssetJob } from "./jobs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** The page Chromium screenshots: the master mark centred on the board colour. */
export function pageHtml(markSvg: string, job: AssetJob): string {
  const side = Math.min(job.width, job.height);
  const markPixels = Math.round(side * job.markHeight);
  return `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:${job.width}px;height:${job.height}px;background:${SPLASH_BACKGROUND};overflow:hidden}
body{display:flex;align-items:center;justify-content:center}
svg{height:${markPixels}px;width:auto;display:block}
</style>${markSvg}`;
}

async function main() {
  const markSvg = readFileSync(join(ROOT, "scripts/pwa-assets/mark.svg"), "utf8");
  const browser = await chromium.launch();
  try {
    const render = async (job: AssetJob): Promise<Buffer> => {
      const page = await browser.newPage({ viewport: { width: job.width, height: job.height }, deviceScaleFactor: 1 });
      await page.setContent(pageHtml(markSvg, job));
      const png = await page.screenshot({ type: "png" });
      await page.close();
      return png;
    };

    for (const job of assetJobs()) {
      const target = join(ROOT, job.output);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, await render(job));
    }

    const favicons = [];
    for (const size of ICO_SIZES) {
      // Small sizes read better with the mark filling more of the square.
      favicons.push({ size, png: await render({ output: "", width: size, height: size, markHeight: 0.86 }) });
    }
    writeFileSync(join(ROOT, "public/favicon.ico"), buildIco(favicons));
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
