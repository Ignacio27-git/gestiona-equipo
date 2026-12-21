// @vitest-environment node
import { describe, expect, test } from "vitest";

import nextConfig from "../../next.config";

import { readRepoFile, repoFileExists } from "./helpers/repo";

type Rule = { source: string; headers: { key: string; value: string }[] };

async function rules(): Promise<Rule[]> {
  return (await nextConfig.headers?.()) as Rule[];
}

async function headersFor(source: string): Promise<Record<string, string>> {
  const rule = (await rules()).find((candidate) => candidate.source === source);
  expect(rule, `no header rule for ${source}`).toBeDefined();
  return Object.fromEntries(rule!.headers.map(({ key, value }) => [key.toLowerCase(), value]));
}

describe("service worker delivery headers (R-OS-12)", () => {
  test("/sw.js is JavaScript, never cached and allowed to control the whole origin", async () => {
    const headers = await headersFor("/sw.js");
    expect(headers["content-type"]).toBe("application/javascript; charset=utf-8");
    expect(headers["cache-control"]).toBe("no-cache, no-store, must-revalidate");
    expect(headers["service-worker-allowed"]).toBe("/");
    expect(headers["content-security-policy"]).toBe("default-src 'self'");
  });

  test("/offline.html is always revalidated", async () => {
    const headers = await headersFor("/offline.html");
    expect(headers["cache-control"]).toBe("no-cache");
  });

  test("no other path gets these rules", async () => {
    expect((await rules()).map((rule) => rule.source).sort()).toEqual(["/familias/:path*", "/offline.html", "/sw.js"]);
  });
});

describe("family link delivery headers (FC-8)", () => {
  test("every /familias response, 404 included, is unindexable, referrer-free and never cached", async () => {
    const headers = await headersFor("/familias/:path*");
    expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["cache-control"]).toBe("no-store");
  });

  test("the rule carries exactly those three headers", async () => {
    expect(Object.keys(await headersFor("/familias/:path*")).sort()).toEqual([
      "cache-control",
      "referrer-policy",
      "x-robots-tag",
    ]);
  });

  test("the app does not publish a robots.txt that would advertise the path", () => {
    expect(repoFileExists("public/robots.txt")).toBe(false);
    expect(repoFileExists("src/app/robots.ts")).toBe(false);
  });
});

describe("route guard leaves the public PWA files alone (R-OS-12)", () => {
  test("the proxy matcher covers only /entrar, /equipos and /admin", () => {
    const source = readRepoFile("src/proxy.ts");
    const matcher = /matcher:\s*(\[[^\]]*\])/.exec(source);
    expect(matcher).not.toBeNull();
    expect(JSON.parse(matcher![1] as string)).toEqual(["/entrar", "/equipos/:path*", "/admin/:path*"]);
  });
});
