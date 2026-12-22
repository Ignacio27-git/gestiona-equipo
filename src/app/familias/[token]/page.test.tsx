import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  familyCalendarFor: vi.fn(),
  connection: vi.fn(async () => undefined),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("@/composition", () => ({ familyCalendarFor: mocks.familyCalendarFor }));
vi.mock("next/server", () => ({ connection: mocks.connection }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));

import FamilyPage, { metadata } from "@/app/familias/[token]/page";
import NotFound from "@/app/familias/[token]/not-found";

const TOKEN = "A".repeat(43);

async function renderPage(token = TOKEN) {
  const props = { params: Promise.resolve({ token }) } as PageProps<"/familias/[token]">;
  return render(await FamilyPage(props));
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
});

describe("public family page", () => {
  it("opts out of static rendering first, then shows the calendar of the token (S-FC-1, S-FC-12)", async () => {
    mocks.familyCalendarFor.mockResolvedValue({ teamName: "Benjamín A", upcoming: [], played: [], goals: [] });

    await renderPage();

    expect(mocks.connection).toHaveBeenCalledTimes(1);
    expect(mocks.connection.mock.invocationCallOrder[0]).toBeLessThan(mocks.familyCalendarFor.mock.invocationCallOrder[0]!);
    expect(mocks.familyCalendarFor).toHaveBeenCalledWith(TOKEN);
    expect(screen.getByRole("heading", { level: 1, name: "Benjamín A" })).toBeInTheDocument();
  });

  it("answers the same 404 whatever the reason the source gives for no calendar (S-FC-7, S-FC-8)", async () => {
    mocks.familyCalendarFor.mockResolvedValue(null);

    await expect(renderPage("abc")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalledTimes(2);
  });

  it("lets an outage surface instead of turning it into a 404", async () => {
    mocks.familyCalendarFor.mockRejectedValue(new Error("down"));

    await expect(renderPage()).rejects.toThrow("down");
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it("keeps crawlers and referrers away (FC-8)", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });
});

describe("public family not-found page", () => {
  it("is neutral: no app chrome, no hint of why", () => {
    render(<NotFound />);

    expect(screen.getByRole("heading", { level: 1, name: "Enlace no disponible" })).toBeInTheDocument();
    expect(screen.getByText(/Pide uno nuevo/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
