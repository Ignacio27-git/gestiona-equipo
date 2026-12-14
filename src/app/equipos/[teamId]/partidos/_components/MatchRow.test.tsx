import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/equipos/[teamId]/partidos/actions", () => ({ restoreMatchAction: vi.fn() }));

import { MatchRow } from "@/app/equipos/[teamId]/partidos/_components/MatchRow";

const MATCH = {
  id: "m1",
  opponent: "Betis",
  isHome: true,
  date: "2026-12-20",
  kickoffAt: Date.parse("2026-12-20T15:00:00Z"),
  round: null,
  competition: null,
};

function renderRow(props: Partial<Parameters<typeof MatchRow>[0]> = {}) {
  return render(
    <ul>
      <MatchRow teamId="t1" match={MATCH} kitName={null} {...props} />
    </ul>,
  );
}

describe("MatchRow", () => {
  it("shows the rival, the venue, the Madrid kickoff and a way to edit the match", () => {
    renderRow();

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("Betis")).toBeInTheDocument();
    expect(within(row).getByText("Local")).toBeInTheDocument();
    expect(within(row).getByText("dom, 20 dic · 16:00")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Editar partido contra Betis" })).toHaveAttribute("href", "/equipos/t1/partidos/m1");
    expect(within(row).queryByRole("button", { name: /Recuperar/ })).toBeNull();
  });

  it("links an active match to its live screen, which sends the visitor to the lineup first (R4.4)", () => {
    renderRow();

    expect(screen.getByRole("link", { name: "Alineación y directo contra Betis" })).toHaveAttribute(
      "href",
      "/equipos/t1/partidos/m1/directo",
    );
  });

  it("says Visitante away and Hora por confirmar when the match has no time (S13.2)", () => {
    renderRow({ match: { ...MATCH, isHome: false, kickoffAt: null } });

    expect(screen.getByText("Visitante")).toBeInTheDocument();
    expect(screen.getByText("dom, 20 dic · Hora por confirmar")).toBeInTheDocument();
  });

  it("adds the round, the competition and the kit only when the match has them", () => {
    const { unmount } = renderRow({ match: { ...MATCH, round: 7, competition: "Liga" }, kitName: "Home" });
    expect(screen.getByText("Jornada 7")).toBeInTheDocument();
    expect(screen.getByText("Liga")).toBeInTheDocument();
    expect(screen.getByText("Home")).toBeInTheDocument();
    unmount();

    renderRow();
    expect(screen.queryByText(/Jornada/)).toBeNull();
    expect(screen.queryByText("Liga")).toBeNull();
    expect(screen.queryByText("Home")).toBeNull();
  });

  it("archived: a way to see it and Recuperar, never Editar", () => {
    const { container } = renderRow({ archived: true });

    const row = screen.getByRole("listitem");
    expect(within(row).getByRole("link", { name: "Ver partido contra Betis" })).toHaveAttribute("href", "/equipos/t1/partidos/m1");
    expect(within(row).getByRole("button", { name: "Recuperar partido contra Betis" })).toHaveAttribute("type", "submit");
    expect(within(row).queryByRole("link", { name: /Editar/ })).toBeNull();
    expect(within(row).queryByRole("link", { name: /directo/ })).toBeNull();
    expect(container.querySelector('input[name="teamId"]')).toHaveValue("t1");
    expect(container.querySelector('input[name="matchId"]')).toHaveValue("m1");
  });
});
