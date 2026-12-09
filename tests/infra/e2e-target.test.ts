// @vitest-environment node
import { describe, expect, test } from "vitest";

import { LOCAL_PORT, resolveE2eTarget } from "../e2e/support/e2e-target";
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
