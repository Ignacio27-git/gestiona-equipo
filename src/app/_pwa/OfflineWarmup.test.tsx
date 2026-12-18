import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ requestWarmup: vi.fn() }));
const pdf = vi.hoisted(() => ({ preloadPdfLibrary: vi.fn() }));
const pathname = vi.hoisted(() => ({ current: "/equipos/t1/partidos/m1" }));
vi.mock("@/app/_pwa/sw-client", () => client);
vi.mock("@/infrastructure/pdf", () => pdf);
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { OFFLINE_WARMUP_DELAY_MS, OfflineWarmup } from "@/app/_pwa/OfflineWarmup";

const URLS = ["/equipos/t1/partidos/m1/directo", "/equipos/t1/partidos/m1/alineacion"];

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: online });
}

beforeEach(() => {
  vi.useFakeTimers();
  client.requestWarmup.mockReset().mockResolvedValue(undefined);
  pdf.preloadPdfLibrary.mockReset();
  pathname.current = "/equipos/t1/partidos/m1";
  setOnline(true);
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "onLine");
});

describe("OfflineWarmup", () => {
  it("debounces: asks for the warm-up 1.5 s after mounting, not before", () => {
    expect(OFFLINE_WARMUP_DELAY_MS).toBe(1500);
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS - 1));
    expect(client.requestWarmup).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(1));

    expect(client.requestWarmup).toHaveBeenCalledTimes(1);
    expect(client.requestWarmup).toHaveBeenCalledWith(URLS);
  });

  it("renders nothing", () => {
    const { container } = render(<OfflineWarmup />);
    expect(container).toBeEmptyDOMElement();
  });

  it("preloads the PDF library when it warms up, so its chunks are stored too", () => {
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    expect(pdf.preloadPdfLibrary).toHaveBeenCalledTimes(1);
  });

  it("re-warms the console when the event log grows, once per quiet period", () => {
    pathname.current = "/equipos/t1/partidos/m1/directo";
    const view = render(<OfflineWarmup revision={3} />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    expect(client.requestWarmup).toHaveBeenCalledTimes(1);

    view.rerender(<OfflineWarmup revision={4} />);
    act(() => void vi.advanceTimersByTime(1000));
    view.rerender(<OfflineWarmup revision={5} />);
    act(() => void vi.advanceTimersByTime(1000));
    expect(client.requestWarmup).toHaveBeenCalledTimes(1);

    act(() => void vi.advanceTimersByTime(500));
    expect(client.requestWarmup).toHaveBeenCalledTimes(2);
    expect(client.requestWarmup).toHaveBeenLastCalledWith(URLS);
  });

  it("does not warm again when nothing changed", () => {
    const view = render(<OfflineWarmup revision={3} />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    view.rerender(<OfflineWarmup revision={3} />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 2));
    expect(client.requestWarmup).toHaveBeenCalledTimes(1);
  });

  it("skips the warm-up while offline", () => {
    setOnline(false);
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 2));
    expect(client.requestWarmup).not.toHaveBeenCalled();
    expect(pdf.preloadPdfLibrary).not.toHaveBeenCalled();
  });

  it("does nothing outside a match", () => {
    pathname.current = "/equipos/t1";
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 2));
    expect(client.requestWarmup).not.toHaveBeenCalled();
  });

  it("cancels a pending warm-up on unmount", () => {
    const view = render(<OfflineWarmup />);
    view.unmount();
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 2));
    expect(client.requestWarmup).not.toHaveBeenCalled();
  });
});
