import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { PlayerRow } from "@/app/_components/player-row/PlayerRow";

const base = {
  number: 7,
  name: "Mateo G.",
  place: "pitch",
  minutes: 14,
  delta: 1,
  owed: false,
} as const;

function renderRow(props: Partial<React.ComponentProps<typeof PlayerRow>> = {}) {
  render(
    <table>
      <tbody>
        <PlayerRow {...base} {...props} />
      </tbody>
    </table>,
  );
  return screen.getByRole("row");
}

describe("PlayerRow", () => {
  test("renders dorsal, name, place, minutes and delta", () => {
    const row = renderRow();
    expect(within(row).getByText("7")).toBeInTheDocument();
    expect(within(row).getByText("Mateo G.")).toBeInTheDocument();
    expect(within(row).getByText("Campo")).toBeInTheDocument();
    expect(within(row).getByText("14'")).toBeInTheDocument();
    expect(within(row).getByText("+1")).toBeInTheDocument();
  });

  test("labels a bench player", () => {
    const row = renderRow({ place: "bench" });
    expect(within(row).getByText("Banquillo")).toBeInTheDocument();
  });

  test("owed is conveyed by text, not colour alone", () => {
    const row = renderRow({ owed: true, delta: -4 });

    expect(row).toHaveAttribute("data-owed");
    expect(within(row).getByText("necesita minutos")).toBeInTheDocument();
    expect(within(row).getByText("−4")).toHaveClass("outline-dashed");
  });

  test("not owed carries no marker", () => {
    const row = renderRow({ owed: false });

    expect(row).not.toHaveAttribute("data-owed");
    expect(within(row).queryByText("necesita minutos")).not.toBeInTheDocument();
  });

  test("a goalkeeper shows the «PT» mark", () => {
    const row = renderRow({ goalkeeper: true });
    expect(within(row).getByText("PT")).toBeInTheDocument();
  });

  test("a long name truncates instead of overflowing", () => {
    const name = "Bartolomé Fernández de la Vega y Montenegro";
    const row = renderRow({ name });
    const text = within(row).getByText(name);

    expect(text).toHaveClass("truncate");
    expect(text.closest("td")).toHaveClass("max-w-0");
  });

  test("a missing shirt number shows a dash; zero stays a number", () => {
    const { unmount } = render(
      <table>
        <tbody>
          <PlayerRow {...base} number={null} />
        </tbody>
      </table>,
    );
    expect(within(screen.getByRole("row")).getByText("–")).toBeInTheDocument();
    unmount();
    const row = renderRow({ number: 0 });
    expect(within(row).getByText("0")).toBeInTheDocument();
  });
});
