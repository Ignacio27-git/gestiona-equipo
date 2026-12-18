import { isPagesCache } from "@/application/pwa/cache-names";
import type { SwMessage } from "@/application/pwa/messages";

const WORKER_URL = "/sw.js";

const supported = (): boolean => typeof navigator !== "undefined" && "serviceWorker" in navigator;

/** The worker that should receive messages: the controller, or the active one of a page it does not control yet. */
async function activeWorker(): Promise<ServiceWorker | null> {
  if (!supported()) return null;
  const { controller } = navigator.serviceWorker;
  if (controller) return controller;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.active ?? null;
}

async function post(message: SwMessage): Promise<void> {
  try {
    (await activeWorker())?.postMessage(message);
  } catch {
    // The worker is an enhancement: a message that cannot be delivered never breaks the page.
  }
}

/**
 * Registers the worker and calls `onUpdateReady` when a newer one is installed and waiting behind the current one.
 * The first install is not an update (no controller yet), and registration failures are swallowed: the app works
 * without a worker.
 */
export async function registerServiceWorker(onUpdateReady: () => void): Promise<void> {
  if (!supported()) return;
  try {
    const registration = await navigator.serviceWorker.register(WORKER_URL, { scope: "/" });
    const notifyIfWaiting = () => {
      if (registration.waiting && navigator.serviceWorker.controller) onUpdateReady();
    };
    notifyIfWaiting();
    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      installing?.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) onUpdateReady();
      });
    });
  } catch {
    // Blocked, private mode, insecure origin: carry on without offline support.
  }
}

/** Asks the worker to fetch and keep these pages (and the assets they need) for offline use. */
export async function requestWarmup(urls: readonly string[]): Promise<void> {
  if (urls.length === 0) return;
  await post({ type: "ge:warm", urls: [...urls] });
}

/**
 * Deletes every personal snapshot. The worker is asked to, and the page deletes the caches itself as well so the purge
 * completes even when no worker controls the page (D-48).
 */
export async function purgePrivateCaches(): Promise<void> {
  await post({ type: "ge:purge" });
  try {
    if (typeof caches === "undefined") return;
    const names = (await caches.keys()).filter(isPagesCache);
    await Promise.all(names.map((name) => caches.delete(name)));
  } catch {
    // Nothing more can be done from the page.
  }
}
