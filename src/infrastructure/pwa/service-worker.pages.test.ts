// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { NETWORK_TIMEOUT_MS, createServiceWorker } from "@/infrastructure/pwa/service-worker";
import {
  ORIGIN,
  createFakeEnvironment,
  fetchEvent,
  html,
  makeResponse,
  navigation,
  subresource,
  type FakeEnvironment,
} from "@/infrastructure/pwa/fake-environment";

const DIRECTO = "/equipos/t1/partidos/m1/directo";

let env: FakeEnvironment;
let worker: ReturnType<typeof createServiceWorker>;

beforeEach(() => {
  vi.useFakeTimers();
  env = createFakeEnvironment();
  env.respond("/offline.html", html("<h1>Sin conexión</h1>"));
  env.caches.cache("ge-shell-v1").entries.set(`${ORIGIN}/offline.html`, html("<h1>Sin conexión</h1>"));
  worker = createServiceWorker(env.deps);
});

afterEach(() => {
  vi.useRealTimers();
});

const open = async (path: string, request = navigation(path)) => {
  const event = fetchEvent(request);
  worker.onFetch(event);
  return { event, response: event.responded === null ? null : await event.responded };
};

describe("network-first pages", () => {
  test("online: serves the network response and stores a snapshot", async () => {
    env.respond(DIRECTO, html("live v1"));

    const { event, response } = await open(DIRECTO);
    await event.settled();

    await expect(response?.text()).resolves.toBe("live v1");
    expect(response?.headers.get("x-ge-source")).toBeNull();
    expect(env.caches.cache("ge-pages-v1").urls()).toContain(`${ORIGIN}${DIRECTO}`);
  });

  test("online again replaces the previous snapshot", async () => {
    env.respond(DIRECTO, html("live v1"));
    await (await open(DIRECTO)).event.settled();
    env.respond(DIRECTO, html("live v2"));
    await (await open(DIRECTO)).event.settled();

    const stored = env.caches.cache("ge-pages-v1").entries.get(`${ORIGIN}${DIRECTO}`);
    await expect(stored?.text()).resolves.toBe("live v2");
  });

  test("offline: serves the snapshot marked as coming from the cache", async () => {
    env.respond(DIRECTO, html("live v1"));
    await (await open(DIRECTO)).event.settled();
    env.goOffline();

    const { response } = await open(DIRECTO);

    expect(response?.status).toBe(200);
    expect(response?.headers.get("x-ge-source")).toBe("cache");
    await expect(response?.text()).resolves.toBe("live v1");
  });

  test("query strings share the snapshot of the page", async () => {
    env.respond(DIRECTO, html("live v1"));
    await (await open(DIRECTO)).event.settled();
    env.goOffline();

    const { response } = await open(`${DIRECTO}?tab=2`);

    await expect(response?.text()).resolves.toBe("live v1");
  });

  test("slow network with a snapshot: serves it after the timeout and refreshes it when the network answers", async () => {
    env.respond(DIRECTO, html("live v1"));
    await (await open(DIRECTO)).event.settled();

    let answer: (response: Response) => void = () => undefined;
    env.respond(DIRECTO, () => new Promise<Response>((resolve) => (answer = resolve)));
    const event = fetchEvent(navigation(DIRECTO));
    worker.onFetch(event);

    await vi.advanceTimersByTimeAsync(NETWORK_TIMEOUT_MS);
    const response = await event.responded;
    expect(response?.headers.get("x-ge-source")).toBe("cache");
    await expect(response?.text()).resolves.toBe("live v1");

    answer(html("live v2"));
    await event.settled();
    const stored = env.caches.cache("ge-pages-v1").entries.get(`${ORIGIN}${DIRECTO}`);
    await expect(stored?.text()).resolves.toBe("live v2");
  });

  test("the timeout is three seconds", () => {
    expect(NETWORK_TIMEOUT_MS).toBe(3000);
  });

  test("slow network without a snapshot waits for the network instead of showing the offline page", async () => {
    let answer: (response: Response) => void = () => undefined;
    env.respond(DIRECTO, () => new Promise<Response>((resolve) => (answer = resolve)));
    const event = fetchEvent(navigation(DIRECTO));
    worker.onFetch(event);

    await vi.advanceTimersByTimeAsync(NETWORK_TIMEOUT_MS + 1);
    answer(html("late"));

    await expect((await event.responded)?.text()).resolves.toBe("late");
  });

  test("offline without a snapshot: serves the offline page", async () => {
    env.goOffline();

    const { response } = await open(DIRECTO);

    expect(response?.status).toBe(200);
    expect(response?.headers.get("x-ge-source")).toBe("offline");
    await expect(response?.text()).resolves.toContain("Sin conexión");
  });

  test("a failing network request does not leave the timer running", async () => {
    env.goOffline();
    await open(DIRECTO);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("what is never stored", () => {
  test("a response redirected to /entrar (expired session)", async () => {
    env.respond(DIRECTO, html("login", { redirected: true }));

    const { event, response } = await open(DIRECTO);
    await event.settled();

    await expect(response?.text()).resolves.toBe("login");
    expect(env.caches.cache("ge-pages-v1").urls()).toEqual([]);
  });

  test("an opaque redirect (what a navigation sees)", async () => {
    env.respond(DIRECTO, makeResponse({ status: 200, type: "opaqueredirect" }));
    const { event } = await open(DIRECTO);
    await event.settled();
    expect(env.caches.cache("ge-pages-v1").urls()).toEqual([]);
  });

  test("error statuses and pages carrying a notice", async () => {
    env.respond(DIRECTO, html("boom", { status: 500 }));
    await (await open(DIRECTO)).event.settled();
    env.respond("/equipos/t1", html("saved", { status: 200 }));
    await (await open("/equipos/t1?aviso=guardado")).event.settled();
    expect(env.caches.cache("ge-pages-v1").urls()).toEqual([]);
  });

  test("/admin navigations go to the network and never to a cache, with the offline page as the fallback", async () => {
    env.respond("/admin/rfaf", html("admin"));
    const online = await open("/admin/rfaf");
    await online.event.settled();
    await expect(online.response?.text()).resolves.toBe("admin");
    expect(env.caches.cache("ge-pages-v1").urls()).toEqual([]);

    env.goOffline();
    const offline = await open("/admin/rfaf");
    expect(offline.response?.headers.get("x-ge-source")).toBe("offline");
  });

  test("other navigations (home) fall back to the offline page only", async () => {
    env.goOffline();
    const { response } = await open("/");
    expect(response?.headers.get("x-ge-source")).toBe("offline");
  });
});

describe("requests the worker leaves alone", () => {
  test.each([
    ["a Server Action POST", () => new Request(`${ORIGIN}/equipos/t1`, { method: "POST", body: "x" })],
    ["an RSC request", () => subresource("/equipos/t1?_rsc=abc")],
    ["an RSC header request", () => subresource("/equipos/t1", { headers: { RSC: "1" } })],
    ["a prefetch", () => subresource("/equipos/t1", { headers: { "Next-Router-Prefetch": "1" } })],
    ["the worker script", () => subresource("/sw.js")],
    ["a cross-origin request", () => new Request("https://cdn.example.test/equipos/t1")],
    ["the image optimiser", () => subresource("/_next/image?url=%2Fa.png&w=64&q=75")],
  ])("%s", async (_name, make) => {
    const { response } = await open("/", make());
    expect(response).toBeNull();
    expect(env.fetch).not.toHaveBeenCalled();
  });
});

describe("static assets are cache-first", () => {
  const CHUNK = "/_next/static/chunks/x.js";

  test("populates the cache once and then serves without the network", async () => {
    env.respond(CHUNK, makeResponse({ body: "code", contentType: "text/javascript" }));
    const first = await open(CHUNK, subresource(CHUNK));
    await first.event.settled();
    await expect(first.response?.text()).resolves.toBe("code");
    expect(env.caches.cache("ge-static-v1").urls()).toEqual([`${ORIGIN}${CHUNK}`]);

    env.fetch.mockClear();
    env.goOffline();
    const second = await open(CHUNK, subresource(CHUNK));
    await expect(second.response?.text()).resolves.toBe("code");
    expect(env.fetch).not.toHaveBeenCalled();
  });

  test("does not store failures or redirects", async () => {
    env.respond(CHUNK, makeResponse({ status: 404, body: "no", contentType: "text/plain" }));
    await (await open(CHUNK, subresource(CHUNK))).event.settled();
    env.respond("/_next/static/chunks/r.js", makeResponse({ body: "x", redirected: true }));
    await (await open("/_next/static/chunks/r.js", subresource("/_next/static/chunks/r.js"))).event.settled();
    expect(env.caches.cache("ge-static-v1").urls()).toEqual([]);
  });
});

describe("shell assets are stale-while-revalidate", () => {
  test("serves the cached copy while refreshing it in the background", async () => {
    env.respond("/icons/icon-192.png", makeResponse({ body: "v1", contentType: "image/png" }));
    const first = await open("/icons/icon-192.png", subresource("/icons/icon-192.png"));
    await first.event.settled();
    await expect(first.response?.text()).resolves.toBe("v1");

    env.respond("/icons/icon-192.png", makeResponse({ body: "v2", contentType: "image/png" }));
    const second = await open("/icons/icon-192.png", subresource("/icons/icon-192.png"));
    await expect(second.response?.text()).resolves.toBe("v1");
    await second.event.settled();

    const stored = env.caches.cache("ge-shell-v1").entries.get(`${ORIGIN}/icons/icon-192.png`);
    await expect(stored?.text()).resolves.toBe("v2");
  });

  test("works offline from the cache", async () => {
    env.respond("/manifest.webmanifest", makeResponse({ body: "{}", contentType: "application/manifest+json" }));
    await (await open("/manifest.webmanifest", subresource("/manifest.webmanifest"))).event.settled();
    env.goOffline();

    const { response } = await open("/manifest.webmanifest", subresource("/manifest.webmanifest"));

    await expect(response?.text()).resolves.toBe("{}");
  });
});
