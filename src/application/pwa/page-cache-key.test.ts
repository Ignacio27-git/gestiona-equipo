import { describe, expect, test } from "vitest";

import { pageCacheKey } from "@/application/pwa/page-cache-key";

describe("pageCacheKey", () => {
  test("is origin plus pathname", () => {
    expect(pageCacheKey("https://app.example.test/equipos/t1?aviso=ok#top")).toBe("https://app.example.test/equipos/t1");
  });

  test("returns null for an invalid URL", () => {
    expect(pageCacheKey("nope")).toBeNull();
  });
});
