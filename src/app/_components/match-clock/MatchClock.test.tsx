import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { formatClock, MatchClock } from "@/app/_components/match-clock/MatchClock";

const base = { seconds: 3725, period: "1.ª parte", periodLength: "30'", running: true } as const;

describe("formatClock", () => {
  test.each([
    [0, "00:00"],
    [59, "00:59"],
    [3725, "62:05"],
    [6000, "100:00"],
  ])("formats %i seconds as %s", (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });

  test("never shows a negative or fractional time", () => {
    expect(formatClock(-5)).toBe("00:00");
    expect(formatClock(61.9)).toBe("01:01");
  });
});

describe("MatchClock", () => {
  afterEach(() => vi.useRealTimers());

  test("shows the formatted time in a time element with tabular figures", () => {
    render(<MatchClock {...base} />);
    const time = screen.getByText("62:05");

    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", "PT62M5S");
    expect(time).toHaveClass("type-display");
  });

  test("renders from props only and never starts a timer", () => {
    vi.useFakeTimers();
    render(<MatchClock {...base} />);

    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(screen.getByText("62:05")).toBeInTheDocument();
  });

  test("shows the period and its length", () => {
    render(<MatchClock {...base} />);
    expect(screen.getByText("1.ª parte")).toBeInTheDocument();
    expect(screen.getByText(/de 30'/)).toBeInTheDocument();
  });

  test("the button pauses a running clock and resumes a paused one", () => {
    const onToggle = vi.fn();
    const { rerender } = render(<MatchClock {...base} onToggle={onToggle} />);

    fireEvent.click(screen.getByRole("button", { name: "Pausar el reloj" }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<MatchClock {...base} running={false} onToggle={onToggle} />);
    expect(screen.getByRole("button", { name: "Reanudar el reloj" })).toBeInTheDocument();
  });

  test("the paused state uses the magnet fill so it stands out", () => {
    const { rerender } = render(<MatchClock {...base} />);
    expect(screen.getByRole("button")).toHaveClass("bg-primary");

    rerender(<MatchClock {...base} running={false} />);
    expect(screen.getByRole("button")).toHaveClass("bg-magnet");
  });

  test("the button is at least 64px by 64px", () => {
    render(<MatchClock {...base} />);
    expect(screen.getByRole("button")).toHaveClass("size-16");
  });

  test("a disabled clock keeps its time but its button cannot be pressed", () => {
    const onToggle = vi.fn();
    render(<MatchClock {...base} running={false} disabled onToggle={onToggle} />);
    const button = screen.getByRole("button", { name: "Reanudar el reloj" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByText("62:05")).toBeInTheDocument();
  });
});
