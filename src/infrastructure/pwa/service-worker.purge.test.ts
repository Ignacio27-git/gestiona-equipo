// @vitest-environment node
import { beforeEach, describe, expect, test } from "vitest";

import { createServiceWorker } from "@/infrastructure/pwa/service-worker";
import {
  ORIGIN,
  createFakeEnvironment,
  fetchEvent,
  html,
  messageEvent,
  navigation,
  type FakeEnvironment,
} from "@/infrastructure/pwa/fake-environment";

let env: FakeEnvironment;
let worker: ReturnType<typeof createServiceWorker>;

beforeEach(() => {
  env = createFakeEnvironment();
  env.respond("/offline.html", html("<h1>Sin conexión</h1>"));
  env.caches.cache("ge-shell-v1").entries.set(`${ORIGIN}/offline.html`, html("<h1>Sin conexión</h1>"));
  worker = createServiceWorker(env.deps);
});

const visit = async (path: string) => {
  env.respond(path, html(`page ${path}`));
  const event = fetchEvent(navigation(path));
  worker.onFetch(event);
  await event.responded;
  await event.settled();
};

describe("purge", () => {
  test("a ge:purge message deletes every page cache and leaves the static cache", async () => {
    await visit("/equipos/t1");
    env.caches.cache("ge-pages-v0");
    env.caches.cache("ge-static-v1").entries.set("x", html("asset"));
    const event = messageEvent({ type: "ge:purge" });

    worker.onMessage(event);
    await event.settled();

    expect([...env.caches.stores.keys()].filter((name) => name.startsWith("ge-pages"))).toEqual([]);
    expect(env.caches.cache("ge-static-v1").urls()).toEqual(["x"]);
  });

  test("a request to /entrar purges the pages and still goes to the network", async () => {
    await visit("/equipos/t1");
    const event = fetchEvent(navigation("/entrar?sesion=caducada"));

    worker.onFetch(event);
    await event.settled();

    expect(event.responded).toBeNull();
    expect(env.caches.stores.has("ge-pages-v1")).toBe(false);
  });

  test("the next user is served the offline page, not the previous user's snapshot", async () => {
    await visit("/equipos/t1");
    const purge = messageEvent({ type: "ge:purge" });
    worker.onMessage(purge);
    await purge.settled();
    env.goOffline();

    const event = fetchEvent(navigation("/equipos/t1"));
    worker.onFetch(event);

    expect((await event.responded)?.headers.get("x-ge-source")).toBe("offline");
  });

  test("a response that arrives after a purge is not stored", async () => {
    let answer: (response: Response) => void = () => undefined;
    env.respond("/equipos/t1", () => new Promise<Response>((resolve) => (answer = resolve)));
    const event = fetchEvent(navigation("/equipos/t1"));
    worker.onFetch(event);

    const purge = messageEvent({ type: "ge:purge" });
    worker.onMessage(purge);
    await purge.settled();
    answer(html("previous user"));
    await event.responded;
    await event.settled();

    expect(env.caches.stores.has("ge-pages-v1")).toBe(false);
  });

  test("garbage messages are ignored", async () => {
    await visit("/equipos/t1");
    const event = messageEvent({ type: "ge:nope" });
    worker.onMessage(event);
    await event.settled();
    expect(env.caches.cache("ge-pages-v1").urls().length).toBeGreaterThan(0);
  });
});

describe("bounded LRU", () => {
  const stored = () => env.caches.cache("ge-pages-v1").urls().filter((url) => !url.includes("/__ge/"));

  test("keeps six visited pages and evicts the least recently used", async () => {
    for (let i = 1; i <= 6; i += 1) {
      env.clock.now += 10;
      await visit(`/equipos/t${i}`);
    }
    expect(stored()).toHaveLength(6);

    env.clock.now += 10;
    await visit("/equipos/t7");

    expect(stored()).toHaveLength(6);
    expect(stored()).not.toContain(`${ORIGIN}/equipos/t1`);
    expect(stored()).toContain(`${ORIGIN}/equipos/t7`);
  });

  test("a revisit makes the page the most recent one", async () => {
    for (let i = 1; i <= 6; i += 1) {
      env.clock.now += 10;
      await visit(`/equipos/t${i}`);
    }
    env.clock.now += 10;
    await visit("/equipos/t1");
    env.clock.now += 10;
    await visit("/equipos/t7");

    expect(stored()).toContain(`${ORIGIN}/equipos/t1`);
    expect(stored()).not.toContain(`${ORIGIN}/equipos/t2`);
  });

  test("concurrent visits never lose index updates (promise mutex)", async () => {
    const events = Array.from({ length: 9 }, (_, i) => {
      env.respond(`/equipos/c${i}`, html(`c${i}`));
      const event = fetchEvent(navigation(`/equipos/c${i}`));
      env.clock.now += 1;
      worker.onFetch(event);
      return event;
    });
    await Promise.all(events.map((event) => event.responded));
    await Promise.all(events.map((event) => event.settled()));

    expect(stored()).toHaveLength(6);
  });
});
