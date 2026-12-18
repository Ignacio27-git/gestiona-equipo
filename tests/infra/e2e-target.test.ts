// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";

import { LOCAL_PORT, RFAF_UNCONFIGURED_PORT, resolveE2eTarget } from "../e2e/support/e2e-target";
import { readRepoFile } from "./helpers/repo";

describe("resolveE2eTarget", () => {
  test("unset BASE_URL targets the local server", () => {
    expect(resolveE2eTarget({})).toEqual({ baseURL: `http://localhost:${LOCAL_PORT}`, remote: false });
    expect(LOCAL_PORT).toBe(3100);
  });

  test.each([[""], ["   "]])("defined-but-empty BASE_URL %j throws (no false green)", (value) => {
    expect(() => resolveE2eTarget({ BASE_URL: value })).toThrow(/BASE_URL/);
  });

  test("a URL without scheme gets https://", () => {
    expect(resolveE2eTarget({ BASE_URL: "app.example.com" })).toEqual({ baseURL: "https://app.example.com", remote: true });
  });

  test("http and https URLs are kept", () => {
    expect(resolveE2eTarget({ BASE_URL: "https://a.example" }).baseURL).toBe("https://a.example");
    expect(resolveE2eTarget({ BASE_URL: "http://a.example:8080" }).baseURL).toBe("http://a.example:8080");
  });

  test("other schemes throw", () => {
    expect(() => resolveE2eTarget({ BASE_URL: "ftp://a.example" })).toThrow(/scheme/);
    expect(() => resolveE2eTarget({ BASE_URL: "file:///etc/passwd" })).toThrow(/scheme/);
  });

  test("trailing slashes are stripped and whitespace trimmed", () => {
    expect(resolveE2eTarget({ BASE_URL: " https://a.example/// " }).baseURL).toBe("https://a.example");
  });
});

describe("e2e wiring", () => {
  test("playwright.config.ts uses the resolver and only starts a local server for local targets", () => {
    const config = readRepoFile("playwright.config.ts");
    expect(config).toContain("resolveE2eTarget");
    expect(config).toMatch(/remote/);
  });

  test("SMK-6 package.json has test:smoke filtering on @smoke and the home test is tagged", () => {
    const scripts = (JSON.parse(readRepoFile("package.json")) as { scripts: Record<string, string> }).scripts;
    expect(scripts["test:smoke"]).toMatch(/playwright test.*--grep @smoke/);
    expect(scripts["test:e2e"]).toBe("playwright test");
    expect(readRepoFile("tests/e2e/home.spec.ts")).toMatch(/tag:\s*"@smoke"/);
  });

  test("E2E-3 ci.yml e2e job does not set BASE_URL", () => {
    expect(readRepoFile(".github/workflows/ci.yml")).not.toMatch(/BASE_URL/);
  });
});

type WebServer = { command: string; url: string; env?: Record<string, string>; reuseExistingServer: boolean; timeout: number };
type Project = { name: string; testMatch?: RegExp; testIgnore?: RegExp; use?: { baseURL?: string } };
type LoadedConfig = { webServer?: WebServer[]; projects: Project[] };

async function loadConfig(baseUrl?: string): Promise<LoadedConfig> {
  vi.resetModules();
  if (baseUrl === undefined) vi.stubEnv("BASE_URL", undefined as unknown as string);
  else vi.stubEnv("BASE_URL", baseUrl);
  if (baseUrl === undefined) delete process.env.BASE_URL;
  return (await import("../../playwright.config")).default as unknown as LoadedConfig;
}

describe("RFAF e2e topology (S-RTO-18, P2)", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("the unconfigured RFAF server has its own port", () => {
    expect(RFAF_UNCONFIGURED_PORT).toBe(3101);
    expect(RFAF_UNCONFIGURED_PORT).not.toBe(LOCAL_PORT);
  });

  test("a local run starts the RFAF server first, built fresh, with a blank contact and no reuse", async () => {
    const [rfaf, main, ...rest] = (await loadConfig()).webServer ?? [];

    expect(rest).toEqual([]);
    expect(rfaf?.command).toBe(`pnpm build && pnpm start --port ${RFAF_UNCONFIGURED_PORT}`);
    expect(rfaf?.url).toBe(`http://localhost:${RFAF_UNCONFIGURED_PORT}`);
    expect(rfaf?.env?.RFAF_CONTACT).toBe("");
    expect(rfaf?.reuseExistingServer).toBe(false);
    expect(main?.command).toBe(`pnpm start --port ${LOCAL_PORT}`);
    expect(main?.url).toBe(`http://localhost:${LOCAL_PORT}`);
    expect(main?.reuseExistingServer).toBe(false);
    expect(main?.env).not.toHaveProperty("RFAF_CONTACT");
  });

  test("the RFAF spec runs only against the RFAF server, every other spec only against the main one", async () => {
    const projects = (await loadConfig()).projects;
    const main = projects.find((p) => p.name === "mobile-chromium");
    const rfaf = projects.find((p) => p.name === "rfaf-unconfigured");

    expect(main?.testIgnore?.test("rfaf-onboarding.spec.ts")).toBe(true);
    expect(main?.testIgnore?.test("admin.spec.ts")).toBe(false);
    expect(rfaf?.testMatch?.test("rfaf-onboarding.spec.ts")).toBe(true);
    expect(rfaf?.testMatch?.test("admin.spec.ts")).toBe(false);
    expect(rfaf?.use?.baseURL).toBe(`http://localhost:${RFAF_UNCONFIGURED_PORT}`);
  });

  test("a remote run starts no server and has no RFAF project", async () => {
    const config = await loadConfig("https://app.example.com");

    expect(config.webServer).toBeUndefined();
    expect(config.projects.map((p) => p.name)).toEqual(["mobile-chromium"]);
  });
});
