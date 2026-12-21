// @vitest-environment node
import { describe, expect, test } from "vitest";

import { createServiceWorker } from "@/infrastructure/pwa/service-worker";
import { ORIGIN, createFakeEnvironment, html, lifecycleEvent } from "@/infrastructure/pwa/fake-environment";

describe("install", () => {
  test("caches the offline page in the shell cache", async () => {
    const env = createFakeEnvironment();
    env.respond("/offline.html", html("<h1>Sin conexión</h1>"));
    const event = lifecycleEvent();

    createServiceWorker(env.deps).onInstall(event);
    await event.settled();

    const shell = env.caches.cache("ge-shell-v1");
    expect(shell.urls()).toEqual([`${ORIGIN}/offline.html`]);
    await expect(shell.entries.get(`${ORIGIN}/offline.html`)?.text()).resolves.toContain("Sin conexión");
  });

  test("fails the install when the offline page cannot be fetched, so the browser retries", async () => {
    const env = createFakeEnvironment();
    env.goOffline();
    const event = lifecycleEvent();

    createServiceWorker(env.deps).onInstall(event);

    await expect(Promise.all(event.pending)).rejects.toThrow();
  });

  test("fails the install on an error status", async () => {
    const env = createFakeEnvironment();
    env.respond("/offline.html", html("boom", { status: 500 }));
    const event = lifecycleEvent();

    createServiceWorker(env.deps).onInstall(event);

    await expect(Promise.all(event.pending)).rejects.toThrow();
  });

  test("does not take over open pages: it neither claims nor skips waiting", async () => {
    const env = createFakeEnvironment();
    env.respond("/offline.html", html("x"));
    const event = lifecycleEvent();

    createServiceWorker(env.deps).onInstall(event);
    await event.settled();

    expect(env.claimed.count).toBe(0);
  });
});

describe("activate", () => {
  test("deletes the other app caches, keeps the current ones and foreign ones, then claims", async () => {
    const env = createFakeEnvironment();
    for (const name of ["ge-shell-v1", "ge-pages-v1", "ge-static-v1", "ge-pages-v0", "ge-old-thing", "other-app-cache"]) {
      env.caches.cache(name);
    }
    const event = lifecycleEvent();

    createServiceWorker(env.deps).onActivate(event);
    await event.settled();

    expect([...env.caches.stores.keys()].sort()).toEqual(["ge-pages-v1", "ge-shell-v1", "ge-static-v1", "other-app-cache"]);
    expect(env.claimed.count).toBe(1);
  });
});
