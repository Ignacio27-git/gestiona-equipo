import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { purgePrivateCaches, registerServiceWorker, requestWarmup } from "@/app/_pwa/sw-client";

type Listener = () => void;

class FakeWorker {
  state = "installing";
  posted: unknown[] = [];
  private listeners: Listener[] = [];
  postMessage(message: unknown) {
    this.posted.push(message);
  }
  addEventListener(_type: string, listener: Listener) {
    this.listeners.push(listener);
  }
  become(state: string) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}

class FakeRegistration {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  active: FakeWorker | null = null;
  private listeners: Listener[] = [];
  addEventListener(_type: string, listener: Listener) {
    this.listeners.push(listener);
  }
  foundUpdate(worker: FakeWorker) {
    this.installing = worker;
    this.listeners.forEach((listener) => listener());
  }
}

function stubServiceWorker(options: { registration?: FakeRegistration; controller?: FakeWorker | null; register?: () => Promise<unknown> } = {}) {
  const registration = options.registration ?? new FakeRegistration();
  const container = {
    controller: options.controller ?? null,
    register: vi.fn(options.register ?? (async () => registration)),
    getRegistration: vi.fn(async () => registration),
  };
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
  return { container, registration };
}

function stubCaches(names: string[]) {
  const deleted: string[] = [];
  const storage = {
    keys: vi.fn(async () => names),
    delete: vi.fn(async (name: string) => {
      deleted.push(name);
      return true;
    }),
  };
  vi.stubGlobal("caches", storage);
  return deleted;
}

beforeEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.unstubAllGlobals();
});

describe("registerServiceWorker", () => {
  it("registers /sw.js with scope /", async () => {
    const { container } = stubServiceWorker();
    await registerServiceWorker(() => undefined);
    expect(container.register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
  });

  it("is a no-op without service worker support", async () => {
    await expect(registerServiceWorker(() => undefined)).resolves.toBeUndefined();
  });

  it("never throws when registration fails", async () => {
    stubServiceWorker({ register: () => Promise.reject(new Error("blocked")) });
    await expect(registerServiceWorker(() => undefined)).resolves.toBeUndefined();
  });

  it("reports a worker that is already waiting while the page is controlled", async () => {
    const registration = new FakeRegistration();
    registration.waiting = new FakeWorker();
    stubServiceWorker({ registration, controller: new FakeWorker() });
    const onUpdateReady = vi.fn();

    await registerServiceWorker(onUpdateReady);

    expect(onUpdateReady).toHaveBeenCalledTimes(1);
  });

  it("reports a new worker once it is installed and waiting behind a controller", async () => {
    const registration = new FakeRegistration();
    stubServiceWorker({ registration, controller: new FakeWorker() });
    const onUpdateReady = vi.fn();
    await registerServiceWorker(onUpdateReady);
    expect(onUpdateReady).not.toHaveBeenCalled();

    const worker = new FakeWorker();
    registration.foundUpdate(worker);
    worker.become("installed");

    expect(onUpdateReady).toHaveBeenCalledTimes(1);
  });

  it("does not report the very first install (no controller yet)", async () => {
    const registration = new FakeRegistration();
    stubServiceWorker({ registration, controller: null });
    const onUpdateReady = vi.fn();
    await registerServiceWorker(onUpdateReady);

    const worker = new FakeWorker();
    registration.foundUpdate(worker);
    worker.become("installed");

    expect(onUpdateReady).not.toHaveBeenCalled();
  });
});

describe("requestWarmup", () => {
  it("posts a ge:warm message to the controlling worker", async () => {
    const controller = new FakeWorker();
    stubServiceWorker({ controller });
    await requestWarmup(["/a", "/b"]);
    expect(controller.posted).toEqual([{ type: "ge:warm", urls: ["/a", "/b"] }]);
  });

  it("falls back to the active worker of the registration", async () => {
    const registration = new FakeRegistration();
    registration.active = new FakeWorker();
    stubServiceWorker({ registration });
    await requestWarmup(["/a"]);
    expect(registration.active.posted).toEqual([{ type: "ge:warm", urls: ["/a"] }]);
  });

  it("does nothing without a worker or without URLs", async () => {
    await expect(requestWarmup(["/a"])).resolves.toBeUndefined();
    const controller = new FakeWorker();
    stubServiceWorker({ controller });
    await requestWarmup([]);
    expect(controller.posted).toEqual([]);
  });
});

describe("purgePrivateCaches", () => {
  it("asks the worker and also deletes the page caches itself, leaving the others", async () => {
    const controller = new FakeWorker();
    stubServiceWorker({ controller });
    const deleted = stubCaches(["ge-pages-v1", "ge-pages-v0", "ge-static-v1", "ge-shell-v1", "other"]);

    await purgePrivateCaches();

    expect(controller.posted).toEqual([{ type: "ge:purge" }]);
    expect(deleted.sort()).toEqual(["ge-pages-v0", "ge-pages-v1"]);
  });

  it("purges from the page when no worker controls it", async () => {
    const deleted = stubCaches(["ge-pages-v1"]);
    await purgePrivateCaches();
    expect(deleted).toEqual(["ge-pages-v1"]);
  });

  it("never throws, even without the Cache API or when it fails", async () => {
    await expect(purgePrivateCaches()).resolves.toBeUndefined();
    vi.stubGlobal("caches", { keys: () => Promise.reject(new Error("denied")) });
    await expect(purgePrivateCaches()).resolves.toBeUndefined();
  });
});
