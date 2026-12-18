// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { splashImages } from "@/app/_pwa/splash-screens";
import { ICON_JOBS, assetJobs } from "../../scripts/pwa-assets/jobs";

import { repoFileExists, repoPath } from "./helpers/repo";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngSize(relativePath: string): { width: number; height: number } {
  const bytes = readFileSync(repoPath(relativePath));
  expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE), `${relativePath} is not a PNG`).toBe(true);
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("committed PWA icons (R-PI-2)", () => {
  test.each([
    ["public/icons/icon-192.png", 192],
    ["public/icons/icon-512.png", 512],
    ["public/icons/icon-maskable-512.png", 512],
    ["public/icons/apple-touch-icon.png", 180],
  ])("%s is a %ipx square PNG", (path, size) => {
    expect(pngSize(path)).toEqual({ width: size, height: size });
  });

  test("the master mark exists", () => {
    expect(repoFileExists("scripts/pwa-assets/mark.svg")).toBe(true);
  });

  test("favicon.ico is an ICO container holding PNG images", () => {
    const bytes = readFileSync(repoPath("public/favicon.ico"));
    expect(bytes.readUInt16LE(0)).toBe(0);
    expect(bytes.readUInt16LE(2)).toBe(1);
    const count = bytes.readUInt16LE(4);
    expect(count).toBeGreaterThanOrEqual(1);
    for (let index = 0; index < count; index += 1) {
      const entry = 6 + index * 16;
      const size = bytes.readUInt32LE(entry + 8);
      const offset = bytes.readUInt32LE(entry + 12);
      expect(bytes.subarray(offset, offset + 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(offset + size).toBeLessThanOrEqual(bytes.length);
    }
  });
});

describe("committed iOS splash images (R-PI-5)", () => {
  test.each(splashImages().map((image) => [image.url, image] as const))("%s has its declared pixel size", (url, image) => {
    expect(pngSize(`public${url}`)).toEqual({ width: image.pixelWidth, height: image.pixelHeight });
  });
});

describe("asset generator job list", () => {
  test("renders the four icons, the favicon sizes and one job per splash image", () => {
    const jobs = assetJobs();
    expect(ICON_JOBS.map((job) => job.output)).toEqual([
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-512.png",
      "public/icons/apple-touch-icon.png",
    ]);
    expect(jobs.filter((job) => job.output.startsWith("public/splash/"))).toHaveLength(24);
    expect(new Set(jobs.map((job) => job.output)).size).toBe(jobs.length);
  });

  test("the maskable icon keeps the mark smaller than the plain one (safe zone)", () => {
    const plain = ICON_JOBS.find((job) => job.output.endsWith("icon-512.png"));
    const maskable = ICON_JOBS.find((job) => job.output.endsWith("icon-maskable-512.png"));
    expect(maskable!.markHeight).toBeLessThan(plain!.markHeight);
  });
});
