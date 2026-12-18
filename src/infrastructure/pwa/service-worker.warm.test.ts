// @vitest-environment node
import { beforeEach, describe, expect, test } from "vitest";

import { createServiceWorker } from "@/infrastructure/pwa/service-worker";
import {
  ORIGIN,
  createFakeEnvironment,
  fetchEvent,
  html,
  makeResponse,
  messageEvent,
  navigation,
  type FakeEnvironment,
} from "@/infrastructure/pwa/fake-environment";

const MATCH = "/equipos/t1/partidos/m1";
const DIRECTO = `${MATCH}/directo`;
const ALINEACION = `${MATCH}/alineacion`;

const withChunks = (...chunks: string[]) =>
  html(`<html>${chunks.map((chunk) => `<script src="/_next/static/chunks/${chunk}" async></script>`).join("")}</html>`);

let env: FakeEnvironment;
let worker: ReturnType<typeof createServiceWorker>;

beforeEach(() => {
  env = createFakeEnvironment();
  worker = createServiceWorker(env.deps);
});

const warm = async (...urls: string[]) => {
  const event = messageEvent({ type: "ge:warm", urls });
  worker.onMessage(event);
  await event.settled();
};

const pages = () => env.caches.cache("ge-pages-v1").urls().filter((url) => !url.includes("/__ge/"));

describe("warm-up", () => {
  test("fetches both pages without following redirects and stores them", async () => {
    env.respond(DIRECTO, withChunks("a.js"));
    env.respond(ALINEACION, withChunks("b.js"));

    await warm(DIRECTO, ALINEACION);

    expect(pages().sort()).toEqual([`${ORIGIN}${ALINEACION}`, `${ORIGIN}${DIRECTO}`]);
    for (const [, init] of env.fetch.mock.calls.filter(([input]) => String(input).includes("/equipos/"))) {
      expect(init?.redirect).toBe("manual");
    }
  });

  test("a redirected or failed page is not stored and does not stop the others", async () => {
    env.respond(DIRECTO, makeResponse({ status: 200, type: "opaqueredirect" }));
    env.respond(ALINEACION, withChunks("b.js"));

    await warm(DIRECTO, ALINEACION);

    expect(pages()).toEqual([`${ORIGIN}${ALINEACION}`]);
  });

  test("a network failure on one page does not abort the other", async () => {
    env.respond(DIRECTO, () => Promise.reject(new TypeError("Failed to fetch")));
    env.respond(ALINEACION, withChunks("b.js"));

    await warm(DIRECTO, ALINEACION);

    expect(pages()).toEqual([`${ORIGIN}${ALINEACION}`]);
  });

  test("stores the static assets the pages reference, once each", async () => {
    env.respond(DIRECTO, withChunks("a.js", "shared.js"));
    env.respond(ALINEACION, withChunks("b.js", "shared.js"));
    for (const chunk of ["a.js", "b.js", "shared.js"]) {
      env.respond(`/_next/static/chunks/${chunk}`, makeResponse({ body: chunk, contentType: "text/javascript" }));
    }

    await warm(DIRECTO, ALINEACION);

    expect(env.caches.cache("ge-static-v1").urls().sort()).toEqual(
      ["a.js", "b.js", "shared.js"].map((chunk) => `${ORIGIN}/_next/static/chunks/${chunk}`),
    );
    const sharedFetches = env.fetch.mock.calls.filter(([input]) => String(input).endsWith("shared.js"));
    expect(sharedFetches).toHaveLength(1);
  });

  test("a failing asset does not abort the others", async () => {
    env.respond(DIRECTO, withChunks("a.js", "b.js"));
    env.respond("/_next/static/chunks/a.js", () => Promise.reject(new TypeError("Failed to fetch")));
    env.respond("/_next/static/chunks/b.js", makeResponse({ body: "b", contentType: "text/javascript" }));

    await warm(DIRECTO);

    expect(env.caches.cache("ge-static-v1").urls()).toEqual([`${ORIGIN}/_next/static/chunks/b.js`]);
  });

  test("fetches at most four assets at a time", async () => {
    const chunks = Array.from({ length: 12 }, (_, i) => `c${i}.js`);
    env.respond(DIRECTO, withChunks(...chunks));
    let running = 0;
    let peak = 0;
    for (const chunk of chunks) {
      env.respond(`/_next/static/chunks/${chunk}`, async () => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        return makeResponse({ body: chunk, contentType: "text/javascript" });
      });
    }

    await warm(DIRECTO);

    expect(peak).toBe(4);
    expect(env.caches.cache("ge-static-v1").urls()).toHaveLength(12);
  });

  test("an asset already stored is refreshed without touching the network", async () => {
    env.respond(DIRECTO, withChunks("a.js", "b.js"));
    env.respond("/_next/static/chunks/a.js", makeResponse({ body: "a", contentType: "text/javascript" }));
    env.respond("/_next/static/chunks/b.js", makeResponse({ body: "b", contentType: "text/javascript" }));
    await warm(DIRECTO);
    env.fetch.mockClear();

    await warm(DIRECTO);

    expect(env.fetch.mock.calls.map(([input]) => String(input))).toEqual([`${ORIGIN}${DIRECTO}`]);
  });

  test("caps the static cache at 400 entries, oldest first", async () => {
    const seeded = env.caches.cache("ge-static-v1");
    for (let i = 0; i < 400; i += 1) seeded.entries.set(`${ORIGIN}/_next/static/chunks/old${i}.js`, html("old"));
    env.respond(DIRECTO, withChunks("fresh.js"));
    env.respond("/_next/static/chunks/fresh.js", makeResponse({ body: "fresh", contentType: "text/javascript" }));

    await warm(DIRECTO);

    expect(seeded.urls()).toHaveLength(400);
    expect(seeded.urls()).not.toContain(`${ORIGIN}/_next/static/chunks/old0.js`);
    expect(seeded.urls()).toContain(`${ORIGIN}/_next/static/chunks/fresh.js`);
  });

  test("the warmed pages are pinned: later visits cannot evict them", async () => {
    env.respond(DIRECTO, withChunks());
    env.respond(ALINEACION, withChunks());
    await warm(DIRECTO, ALINEACION);

    for (let i = 1; i <= 8; i += 1) {
      env.clock.now += 10;
      env.respond(`/equipos/v${i}`, html(`v${i}`));
      const event = fetchEvent(navigation(`/equipos/v${i}`));
      worker.onFetch(event);
      await event.responded;
      await event.settled();
    }

    expect(pages()).toContain(`${ORIGIN}${DIRECTO}`);
    expect(pages()).toContain(`${ORIGIN}${ALINEACION}`);
    expect(pages()).toHaveLength(8);
  });

  test("warming another match repins and lets the previous pair age out", async () => {
    const OTHER = "/equipos/t1/partidos/m2";
    for (const path of [DIRECTO, ALINEACION, `${OTHER}/directo`, `${OTHER}/alineacion`]) env.respond(path, withChunks());
    await warm(DIRECTO, ALINEACION);
    env.clock.now += 100;
    await warm(`${OTHER}/directo`, `${OTHER}/alineacion`);

    expect(pages()).toHaveLength(4);
    for (let i = 1; i <= 7; i += 1) {
      env.clock.now += 10;
      env.respond(`/equipos/v${i}`, html(`v${i}`));
      const event = fetchEvent(navigation(`/equipos/v${i}`));
      worker.onFetch(event);
      await event.responded;
      await event.settled();
    }

    expect(pages()).toContain(`${ORIGIN}${OTHER}/directo`);
    expect(pages()).toContain(`${ORIGIN}${OTHER}/alineacion`);
    expect(pages()).not.toContain(`${ORIGIN}${DIRECTO}`);
    expect(pages()).toHaveLength(8);
  });

  test("a warm-up that finishes after a purge stores nothing", async () => {
    let answer: (response: Response) => void = () => undefined;
    env.respond(DIRECTO, () => new Promise<Response>((resolve) => (answer = resolve)));
    const event = messageEvent({ type: "ge:warm", urls: [DIRECTO] });
    worker.onMessage(event);

    const purge = messageEvent({ type: "ge:purge" });
    worker.onMessage(purge);
    await purge.settled();
    answer(withChunks());
    await event.settled();

    expect(env.caches.stores.has("ge-pages-v1")).toBe(false);
  });

  test("rejects warm-up URLs that are not pages (the parser drops the message)", async () => {
    await warm("/admin/rfaf");
    expect(env.fetch).not.toHaveBeenCalled();
  });
});
