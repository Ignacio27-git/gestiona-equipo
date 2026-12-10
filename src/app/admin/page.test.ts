import { describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("next/navigation", () => ({ redirect }));

import AdminHomePage from "@/app/admin/page";

describe("admin home", () => {
  it("opens the coaches list", () => {
    expect(() => AdminHomePage()).toThrow("NEXT_REDIRECT:/admin/entrenadores");
  });
});
