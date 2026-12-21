import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ requestWarmup: vi.fn() }));
const pdf = vi.hoisted(() => ({ preloadPdfLibrary: vi.fn() }));
const localStore = vi.hoisted(() => ({ preloadLocalStore: vi.fn() }));
const pathname = vi.hoisted(() => ({ current: "/equipos/t1/partidos/m1" }));
vi.mock("@/app/_pwa/sw-client", () => client);
vi.mock("@/infrastructure/pdf", () => pdf);
vi.mock("@/app/_local-store/local-event-log", () => localStore);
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
  localStore.preloadLocalStore.mockReset();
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

  it("preloads the local store when it warms up, so the console can open offline on a first visit (D-49)", () => {
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS - 1));
    expect(localStore.preloadLocalStore).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(1));
    expect(localStore.preloadLocalStore).toHaveBeenCalledTimes(1);
  });

  it("warms once per mount: rendering again with the same page asks for nothing more (PD3)", () => {
    pathname.current = "/equipos/t1/partidos/m1/directo";
    const view = render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    expect(client.requestWarmup).toHaveBeenCalledTimes(1);

    view.rerender(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 3));
    expect(client.requestWarmup).toHaveBeenCalledTimes(1);
    expect(localStore.preloadLocalStore).toHaveBeenCalledTimes(1);
  });

  it("warms again when the page changes", () => {
    const view = render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    pathname.current = "/equipos/t1/partidos/m2";
    view.rerender(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS));
    expect(client.requestWarmup).toHaveBeenCalledTimes(2);
    expect(client.requestWarmup).toHaveBeenLastCalledWith(["/equipos/t1/partidos/m2/directo", "/equipos/t1/partidos/m2/alineacion"]);
  });

  it("skips the warm-up while offline", () => {
    setOnline(false);
    render(<OfflineWarmup />);
    act(() => void vi.advanceTimersByTime(OFFLINE_WARMUP_DELAY_MS * 2));
    expect(client.requestWarmup).not.toHaveBeenCalled();
    expect(pdf.preloadPdfLibrary).not.toHaveBeenCalled();
    expect(localStore.preloadLocalStore).not.toHaveBeenCalled();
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
