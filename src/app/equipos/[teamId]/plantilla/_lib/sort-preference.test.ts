// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => store }));

import {
  readSortPreference,
  SORT_COOKIE,
  sortCode,
  sortFromCode,
} from "@/app/equipos/[teamId]/plantilla/_lib/sort-preference";

describe("sort codes", () => {
  it("round-trips every sort mode through its URL code", () => {
    expect(sortCode("manual")).toBe("manual");
    expect(sortCode("position")).toBe("posicion");
    expect(sortCode("position-desc")).toBe("posicion-desc");
    expect(sortCode("number")).toBe("dorsal");
    for (const mode of ["manual", "position", "position-desc", "number"] as const) {
      expect(sortFromCode(sortCode(mode))).toBe(mode);
    }
  });

  it("knows nothing about a code that is not one of the four", () => {
    expect(sortFromCode("position")).toBeNull();
    expect(sortFromCode("toString")).toBeNull();
    expect(sortFromCode(["dorsal"])).toBeNull();
    expect(sortFromCode(undefined)).toBeNull();
  });
});

describe("readSortPreference", () => {
  beforeEach(() => store.get.mockReset());

  it("uses the manual order when nothing was asked for or remembered", async () => {
    store.get.mockReturnValue(undefined);
    expect(await readSortPreference(undefined)).toBe("manual");
    expect(store.get).toHaveBeenCalledWith(SORT_COOKIE);
  });

  it("uses the order remembered on this device", async () => {
    store.get.mockReturnValue({ name: SORT_COOKIE, value: "posicion-desc" });
    expect(await readSortPreference(undefined)).toBe("position-desc");
  });

  it("lets the URL win over the cookie", async () => {
    store.get.mockReturnValue({ name: SORT_COOKIE, value: "posicion-desc" });
    expect(await readSortPreference("dorsal")).toBe("number");
  });

  it("ignores a made-up URL value or cookie and falls back", async () => {
    store.get.mockReturnValue({ name: SORT_COOKIE, value: "<b>x</b>" });
    expect(await readSortPreference("nonsense")).toBe("manual");

    store.get.mockReturnValue({ name: SORT_COOKIE, value: "dorsal" });
    expect(await readSortPreference("nonsense")).toBe("number");
  });
});
