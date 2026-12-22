import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ registerServiceWorker: vi.fn() }));
vi.mock("@/app/_pwa/sw-client", () => client);
const nav = vi.hoisted(() => ({ pathname: "/equipos" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { PwaRegistrar } from "@/app/_pwa/PwaRegistrar";

beforeEach(() => {
  client.registerServiceWorker.mockReset().mockResolvedValue(undefined);
  nav.pathname = "/equipos";
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PwaRegistrar", () => {
  it("renders nothing visible and does not register outside production (dev and test)", () => {
    const { container } = render(<PwaRegistrar />);
    expect(client.registerServiceWorker).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("registers the worker in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<PwaRegistrar />);
    expect(client.registerServiceWorker).toHaveBeenCalledTimes(1);
  });

  it("does not register on the public family pages, even in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    nav.pathname = "/familias/abc";
    const { container } = render(<PwaRegistrar />);
    expect(client.registerServiceWorker).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("does not treat a path that only starts with familias as a family page", () => {
    vi.stubEnv("NODE_ENV", "production");
    nav.pathname = "/familiasx";
    render(<PwaRegistrar />);
    expect(client.registerServiceWorker).toHaveBeenCalledTimes(1);
  });

  it("shows no install button or banner of its own", () => {
    vi.stubEnv("NODE_ENV", "production");
    const { container } = render(<PwaRegistrar />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the update hint once the worker reports a waiting update", () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<PwaRegistrar />);
    expect(screen.queryByRole("status")).toBeNull();

    const onUpdateReady = client.registerServiceWorker.mock.calls[0]?.[0] as () => void;
    act(() => onUpdateReady());

    expect(screen.getByRole("status")).toHaveTextContent("Nueva versión lista");
  });

  it("survives a failing registration", async () => {
    vi.stubEnv("NODE_ENV", "production");
    client.registerServiceWorker.mockRejectedValue(new Error("boom"));
    const { container } = render(<PwaRegistrar />);
    await act(async () => undefined);
    expect(container).toBeEmptyDOMElement();
  });
});
