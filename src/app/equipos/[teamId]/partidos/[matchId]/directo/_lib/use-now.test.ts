import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { useNow } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-now";

const hide = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    hide("visible");
  });

  test("renders the given instant first and the browser instant right after mounting", () => {
    const { result } = renderHook(() => useNow(5_000, false));
    expect(result.current).toBe(5_000);
    act(() => void vi.advanceTimersByTime(0));
    expect(result.current).toBe(10_000);
  });

  test("ticks every 500 ms while active", () => {
    const { result } = renderHook(() => useNow(5_000, true));
    act(() => void vi.advanceTimersByTime(1_000));
    expect(result.current).toBe(11_000);
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe(11_500);
  });

  test("does not tick while inactive", () => {
    const { result } = renderHook(() => useNow(5_000, false));
    act(() => void vi.advanceTimersByTime(0));
    act(() => void vi.advanceTimersByTime(5_000));
    expect(result.current).toBe(10_000);
  });

  test("stops ticking when it becomes inactive and starts again when active", () => {
    const { result, rerender } = renderHook(({ active }) => useNow(0, active), { initialProps: { active: true } });
    act(() => void vi.advanceTimersByTime(0));
    rerender({ active: false });
    act(() => void vi.advanceTimersByTime(2_000));
    expect(result.current).toBe(10_000);
    rerender({ active: true });
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe(12_500);
  });

  test("refreshes at once when the page becomes visible again, even while inactive", () => {
    const { result } = renderHook(() => useNow(0, false));
    act(() => void vi.advanceTimersByTime(0));
    hide("hidden");
    vi.setSystemTime(70_000);
    act(() => hide("visible"));
    expect(result.current).toBe(70_000);
  });

  test("ignores the hidden state and removes its listener on unmount", () => {
    const { result, unmount } = renderHook(() => useNow(0, false));
    act(() => void vi.advanceTimersByTime(0));
    vi.setSystemTime(20_000);
    act(() => hide("hidden"));
    expect(result.current).toBe(10_000);
    unmount();
    vi.setSystemTime(30_000);
    act(() => hide("visible"));
    expect(result.current).toBe(10_000);
  });
});
