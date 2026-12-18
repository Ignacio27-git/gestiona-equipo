import { describe, expect, test } from "vitest";

import { CACHE_PREFIX, CACHE_SCHEMA_VERSION, cacheNames, isAppCache } from "@/application/pwa/cache-names";

describe("cache names", () => {
  test("are deterministic and carry the schema version", () => {
    expect(CACHE_PREFIX).toBe("ge-");
    expect(CACHE_SCHEMA_VERSION).toBe("v1");
    expect(cacheNames()).toEqual({ shell: "ge-shell-v1", static: "ge-static-v1", pages: "ge-pages-v1" });
    expect(cacheNames()).toEqual(cacheNames());
  });

  test("differ between versions", () => {
    const next = cacheNames("v2");
    expect(next).toEqual({ shell: "ge-shell-v2", static: "ge-static-v2", pages: "ge-pages-v2" });
    expect(Object.values(next)).not.toContain(cacheNames().pages);
  });

  test("isAppCache recognises only the ge- prefix", () => {
    expect(isAppCache("ge-pages-v0")).toBe(true);
    expect(isAppCache("workbox-precache")).toBe(false);
    expect(isAppCache("gene-pool")).toBe(false);
  });
});
