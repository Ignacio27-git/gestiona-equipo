import { beforeEach, describe, expect, it, vi } from "vitest";

const { currentViewer, redirect } = vi.hoisted(() => ({
  currentViewer: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ currentViewer }));
vi.mock("next/navigation", () => ({ redirect }));

import { redirectIfRefused, requireAdmin } from "@/app/admin/_guard";

describe("requireAdmin", () => {
  beforeEach(() => {
    currentViewer.mockReset();
    redirect.mockClear();
  });

  it("returns the viewer of a club admin", async () => {
    currentViewer.mockResolvedValue({ userId: "a", isClubAdmin: true });

    await expect(requireAdmin()).resolves.toEqual({ userId: "a", isClubAdmin: true });
  });

  it("sends a visitor without a session to login", async () => {
    currentViewer.mockResolvedValue(null);

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("sends a coach to their own teams instead of showing the admin area", async () => {
    currentViewer.mockResolvedValue({ userId: "c", isClubAdmin: false });

    await expect(requireAdmin()).rejects.toThrow("NEXT_REDIRECT:/equipos");
  });
});

describe("redirectIfRefused", () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  it("passes successes and other failures through untouched", () => {
    const success = { ok: true, value: 1 } as const;
    const notFound = { ok: false, error: { kind: "not-found" } } as const;

    expect(redirectIfRefused(success)).toBe(success);
    expect(redirectIfRefused(notFound)).toBe(notFound);
  });

  it("redirects an expired session to login and a refused viewer to my teams", () => {
    expect(() => redirectIfRefused({ ok: false, error: { kind: "unauthenticated" } })).toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
    expect(() => redirectIfRefused({ ok: false, error: { kind: "forbidden" } })).toThrow("NEXT_REDIRECT:/equipos");
  });
});
