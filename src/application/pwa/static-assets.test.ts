// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import { STATIC_LIMIT, extractStaticAssets, planStaticEviction } from "@/application/pwa/static-assets";

// Prerendered page from a real `next build` (home page, no personal data).
const html = readFileSync(fileURLToPath(new URL("./__fixtures__/next-page.html", import.meta.url)), "utf8");

describe("extractStaticAssets", () => {
  test("finds every versioned asset of a real Next page once, as an absolute path", () => {
    const assets = extractStaticAssets(html);
    expect(assets).toContain("/_next/static/chunks/2cpuf9c4-ak96.css");
    expect(assets).toContain("/_next/static/chunks/0237q0ywlvoao.js");
    expect(assets).toContain("/_next/static/chunks/turbopack-2lihmh2pdnr2x.js");
    expect(assets).toContain("/_next/static/chunks/21bho-_943-lq.js");
    expect(new Set(assets).size).toBe(assets.length);
    expect(assets.every((asset) => asset.startsWith("/_next/static/"))).toBe(true);
    expect(assets.some((asset) => asset.includes("\\") || asset.includes('"'))).toBe(false);
  });

  test("normalises the relative chunk list of the Turbopack runtime", () => {
    const assets = extractStaticAssets('{"otherChunks":["static/chunks/a1.js","static/chunks/b2.js"]}');
    expect(assets).toEqual(["/_next/static/chunks/a1.js", "/_next/static/chunks/b2.js"]);
  });

  test("ignores non-static URLs and keeps other asset kinds", () => {
    const assets = extractStaticAssets(
      '<link href="/fonts/a.woff2"><img src="/_next/static/media/logo.abc.svg"><script src="/other/static.js">',
    );
    expect(assets).toEqual(["/_next/static/media/logo.abc.svg"]);
  });

  test("caps the list", () => {
    const many = Array.from({ length: 100 }, (_, i) => `"/_next/static/chunks/c${i}.js"`).join(",");
    expect(extractStaticAssets(many)).toHaveLength(60);
    expect(extractStaticAssets(many, 5)).toHaveLength(5);
  });
});

describe("planStaticEviction", () => {
  test("static cache cap is 400", () => {
    expect(STATIC_LIMIT).toBe(400);
  });

  test("drops the oldest entries beyond the cap (FIFO)", () => {
    expect(planStaticEviction(["a", "b", "c"], 2)).toEqual(["a"]);
    expect(planStaticEviction(["a", "b", "c"], 3)).toEqual([]);
    const keys = Array.from({ length: 403 }, (_, i) => `k${i}`);
    expect(planStaticEviction(keys)).toEqual(["k0", "k1", "k2"]);
  });
});
