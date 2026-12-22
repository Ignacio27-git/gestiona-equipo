// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => store }));

import {
  isStatsSortCode,
  nextStatsSort,
  readStatsSortPreference,
  STATS_SORT_COOKIE,
} from "@/app/equipos/[teamId]/estadisticas/_lib/sort-preference";

describe("nextStatsSort", () => {
  it("starts a number column from the most to the least, then reverses it on the next tap", () => {
    const first = nextStatsSort({ column: "manual" }, "goals");
    expect(first).toEqual({ column: "goals", direction: "desc" });
    const second = nextStatsSort(first, "goals");
    expect(second).toEqual({ column: "goals", direction: "asc" });
    expect(nextStatsSort(second, "goals")).toEqual({ column: "goals", direction: "desc" });
  });

  it("starts the name column from A to Z, then reverses it", () => {
    const first = nextStatsSort({ column: "manual" }, "name");
    expect(first).toEqual({ column: "name", direction: "asc" });
    expect(nextStatsSort(first, "name")).toEqual({ column: "name", direction: "desc" });
  });

  it("restarts from the first-tap direction when another column was active", () => {
    expect(nextStatsSort({ column: "name", direction: "desc" }, "minutes")).toEqual({ column: "minutes", direction: "desc" });
    expect(nextStatsSort({ column: "goals", direction: "asc" }, "name")).toEqual({ column: "name", direction: "asc" });
  });
});

describe("isStatsSortCode", () => {
  it("accepts manual and the explicit column codes the page writes", () => {
    expect(isStatsSortCode("manual")).toBe(true);
    expect(isStatsSortCode("goles-desc")).toBe(true);
    expect(isStatsSortCode("nombre-asc")).toBe(true);
    expect(isStatsSortCode("media")).toBe(true);
  });

  it("rejects anything else, of any type", () => {
    expect(isStatsSortCode("banana")).toBe(false);
    expect(isStatsSortCode("goles-up")).toBe(false);
    expect(isStatsSortCode("constructor")).toBe(false);
    expect(isStatsSortCode(["goles"])).toBe(false);
    expect(isStatsSortCode(undefined)).toBe(false);
  });
});

describe("readStatsSortPreference", () => {
  beforeEach(() => store.get.mockReset());

  it("uses the manual order when nothing was asked for or remembered", async () => {
    store.get.mockReturnValue(undefined);
    expect(await readStatsSortPreference(undefined)).toEqual({ column: "manual" });
    expect(store.get).toHaveBeenCalledWith(STATS_SORT_COOKIE);
  });

  it("uses the order remembered on this device", async () => {
    store.get.mockReturnValue({ name: STATS_SORT_COOKIE, value: "goles-desc" });
    expect(await readStatsSortPreference(undefined)).toEqual({ column: "goals", direction: "desc" });
  });

  it("lets a valid ?orden= win over the cookie", async () => {
    store.get.mockReturnValue({ name: STATS_SORT_COOKIE, value: "goles-desc" });
    expect(await readStatsSortPreference("minutos")).toEqual({ column: "minutes", direction: "desc" });
    expect(await readStatsSortPreference("manual")).toEqual({ column: "manual" });
  });

  it("falls back to the manual order for an invalid cookie or ?orden=, without error", async () => {
    store.get.mockReturnValue({ name: STATS_SORT_COOKIE, value: "<b>x</b>" });
    expect(await readStatsSortPreference(undefined)).toEqual({ column: "manual" });

    store.get.mockReturnValue({ name: STATS_SORT_COOKIE, value: "goles-desc" });
    expect(await readStatsSortPreference("banana")).toEqual({ column: "manual" });
    expect(await readStatsSortPreference(["goles", "minutos"])).toEqual({ column: "manual" });
  });
});
