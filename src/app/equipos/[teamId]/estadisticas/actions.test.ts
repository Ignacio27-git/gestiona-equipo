// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));

import { setStatsSortAction } from "@/app/equipos/[teamId]/estadisticas/actions";
import { STATS_SORT_COOKIE } from "@/app/equipos/[teamId]/estadisticas/_lib/sort-preference";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const STATS = `/equipos/${TEAM}/estadisticas`;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe("setStatsSortAction", () => {
  beforeEach(() => {
    cookieStore.set.mockReset();
    redirect.mockClear();
  });

  it("remembers the order on this device and shows the table with it in the URL", async () => {
    await expect(setStatsSortAction(form({ teamId: TEAM, orden: "goles-desc" }))).rejects.toThrow(`NEXT_REDIRECT:${STATS}?orden=goles-desc`);

    expect(cookieStore.set).toHaveBeenCalledWith(
      STATS_SORT_COOKIE,
      "goles-desc",
      expect.objectContaining({ path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 }),
    );
  });

  it("stores and redirects with the explicit form of a bare column code", async () => {
    await expect(setStatsSortAction(form({ teamId: TEAM, orden: "nombre" }))).rejects.toThrow(`NEXT_REDIRECT:${STATS}?orden=nombre-asc`);
    expect(cookieStore.set).toHaveBeenCalledWith(STATS_SORT_COOKIE, "nombre-asc", expect.any(Object));
  });

  it("remembers the manual order too", async () => {
    await expect(setStatsSortAction(form({ teamId: TEAM, orden: "manual" }))).rejects.toThrow(`NEXT_REDIRECT:${STATS}?orden=manual`);
    expect(cookieStore.set).toHaveBeenCalledWith(STATS_SORT_COOKIE, "manual", expect.any(Object));
  });

  it("stores nothing for a made-up order and shows the table without a parameter", async () => {
    await expect(setStatsSortAction(form({ teamId: TEAM, orden: "../x" }))).rejects.toThrow(`NEXT_REDIRECT:${STATS}`);
    expect(redirect).toHaveBeenLastCalledWith(STATS);
    expect(cookieStore.set).not.toHaveBeenCalled();

    await expect(setStatsSortAction(form({ teamId: TEAM }))).rejects.toThrow(`NEXT_REDIRECT:${STATS}`);
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("falls back to the team list when the team id is not a uuid", async () => {
    await expect(setStatsSortAction(form({ teamId: "../admin", orden: "goles-desc" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
    expect(cookieStore.set).not.toHaveBeenCalled();
  });
});
