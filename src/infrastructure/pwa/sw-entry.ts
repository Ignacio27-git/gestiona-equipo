import { createServiceWorker } from "@/infrastructure/pwa/service-worker";
import type { SwGlobalScope } from "@/infrastructure/pwa/sw-types";

// Entry point of `public/sw.js` (bundled by scripts/build-sw.ts): the only file that touches the worker's globals.
const scope = self as unknown as SwGlobalScope;

const worker = createServiceWorker({
  caches: scope.caches,
  fetch: (input, init) => scope.fetch(input, init),
  now: () => Date.now(),
  setTimeout: (callback, milliseconds) => setTimeout(callback, milliseconds),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  origin: scope.location.origin,
  claimClients: () => scope.clients.claim(),
});

scope.addEventListener("install", (event) => worker.onInstall(event));
scope.addEventListener("activate", (event) => worker.onActivate(event));
scope.addEventListener("fetch", (event) => worker.onFetch(event));
scope.addEventListener("message", (event) => worker.onMessage(event));
