import { act, renderHook } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { useWakeLock } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-wake-lock";

class FakeSentinel extends EventTarget {
  released = false;
  release = vi.fn(async () => {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  });
  /** The browser releases the lock by itself, e.g. when the tab is hidden. */
  lose() {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  }
}

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
};

const flush = () => act(async () => void (await Promise.resolve()));

let sentinels: FakeSentinel[];
let request: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sentinels = [];
  request = vi.fn(async () => {
    const sentinel = new FakeSentinel();
    sentinels.push(sentinel);
    return sentinel;
  });
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
});

afterEach(() => {
  delete (navigator as { wakeLock?: unknown }).wakeLock;
  setVisibility("visible");
});

describe("useWakeLock", () => {
  test("reports unsupported without the Wake Lock API and requests nothing", async () => {
    delete (navigator as { wakeLock?: unknown }).wakeLock;
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(result.current).toBe("unsupported");
  });

  test("requests a screen lock while wanted and reports it active", async () => {
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(request).toHaveBeenCalledWith("screen");
    expect(result.current).toBe("active");
  });

  test("does not request a lock while not wanted", async () => {
    const { result } = renderHook(() => useWakeLock(false));
    await flush();
    expect(request).not.toHaveBeenCalled();
    expect(result.current).toBe("released");
  });

  test("a rejected request leaves the console usable with a released state", async () => {
    request.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(result.current).toBe("released");
  });

  test("any other rejection is handled the same way", async () => {
    request.mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    expect(result.current).toBe("released");
  });

  test("follows the sentinel release event and re-requests when the page is visible again (S4.16)", async () => {
    const { result } = renderHook(() => useWakeLock(true));
    await flush();
    act(() => {
      setVisibility("hidden");
      sentinels[0]!.lose();
    });
    expect(result.current).toBe("released");
    expect(request).toHaveBeenCalledTimes(1);

    act(() => setVisibility("visible"));
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.current).toBe("active");
  });

  test("does not re-request on visible while the lock is still held", async () => {
    renderHook(() => useWakeLock(true));
    await flush();
    act(() => setVisibility("visible"));
    await flush();
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("does not re-request on visible once it is no longer wanted", async () => {
    const { rerender } = renderHook(({ wanted }) => useWakeLock(wanted), { initialProps: { wanted: true } });
    await flush();
    rerender({ wanted: false });
    await flush();
    act(() => setVisibility("visible"));
    await flush();
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("releases the lock when no longer wanted and on unmount", async () => {
    const { result, rerender, unmount } = renderHook(({ wanted }) => useWakeLock(wanted), { initialProps: { wanted: true } });
    await flush();
    rerender({ wanted: false });
    await flush();
    expect(sentinels[0]!.release).toHaveBeenCalled();
    expect(result.current).toBe("released");

    rerender({ wanted: true });
    await flush();
    unmount();
    expect(sentinels[1]!.release).toHaveBeenCalled();
  });

  test("a lock granted after unmounting is released at once", async () => {
    let resolve!: (sentinel: FakeSentinel) => void;
    request.mockImplementationOnce(() => new Promise<FakeSentinel>((r) => (resolve = r)));
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    const late = new FakeSentinel();
    await act(async () => resolve(late));
    expect(late.release).toHaveBeenCalled();
  });
});

describe("hydration", () => {
  function Probe() {
    return <p>{useWakeLock(false)}</p>;
  }

  test("the server render and the first client render agree, whatever the browser supports", async () => {
    // The server has no Wake Lock API; the browser that hydrates the page does.
    delete (navigator as { wakeLock?: unknown }).wakeLock;
    const html = renderToString(<Probe />);
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });

    const container = document.createElement("div");
    container.innerHTML = html;
    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(container, <Probe />, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toBe("released");
  });
});
