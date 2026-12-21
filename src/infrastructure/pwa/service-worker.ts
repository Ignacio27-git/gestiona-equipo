import { cacheNames, isAppCache, isPagesCache } from "@/application/pwa/cache-names";
import { classifyRequest } from "@/application/pwa/classify-request";
import { isCacheable } from "@/application/pwa/is-cacheable";
import {
  parsePagesIndex,
  pinOnly,
  planEviction,
  removeEntries,
  touchEntry,
  type PagesIndex,
} from "@/application/pwa/lru-index";
import { parseSwMessage } from "@/application/pwa/messages";
import { pageCacheKey } from "@/application/pwa/page-cache-key";
import { extractStaticAssets, planStaticEviction } from "@/application/pwa/static-assets";
import type {
  ExtendableEventLike,
  FetchEventLike,
  MessageEventLike,
  ServiceWorkerDeps,
  SwCache,
} from "@/infrastructure/pwa/sw-types";

/** How long a page waits for the network before the stored snapshot is served instead. */
export const NETWORK_TIMEOUT_MS = 3000;

export const OFFLINE_PATH = "/offline.html";

const SOURCE_HEADER = "x-ge-source";

/** Assets fetched at the same time during a warm-up. */
const WARM_CONCURRENCY = 4;

const TIMED_OUT = Symbol("timed out");

const ignore = (): undefined => undefined;

/** Runs `task` over `items` with at most `limit` in flight; a failing item never stops the others. */
async function forEachPooled<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const item = items[next++] as T;
      await task(item).catch(ignore);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export interface ServiceWorker {
  onInstall(event: ExtendableEventLike): void;
  onActivate(event: ExtendableEventLike): void;
  onFetch(event: FetchEventLike): void;
  onMessage(event: MessageEventLike): void;
}

/** Copies a stored response, marking where it came from so the pages and the e2e tests can tell. */
function withSource(response: Response, source: "cache" | "offline"): Response {
  const headers = new Headers(response.headers);
  headers.set(SOURCE_HEADER, source);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function requestHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });
  return headers;
}

function responseFacts(method: string, url: string, response: Response) {
  return {
    method,
    url,
    ok: response.ok,
    type: response.type,
    redirected: response.redirected,
    contentType: response.headers.get("content-type"),
  };
}

/**
 * Builds the worker's handlers over injected dependencies. The routing and cacheability decisions live in
 * `@/application/pwa`; this adapter only talks to the caches and the network (D-48).
 */
export function createServiceWorker(deps: ServiceWorkerDeps): ServiceWorker {
  const names = cacheNames();
  const offlineUrl = `${deps.origin}${OFFLINE_PATH}`;

  async function offlinePage(): Promise<Response> {
    const shell = await deps.caches.open(names.shell);
    const stored = await shell.match(offlineUrl);
    return stored === undefined ? new Response("Sin conexión", { status: 503 }) : withSource(stored, "offline");
  }

  async function snapshotOrOffline(key: string): Promise<Response> {
    const pages = await deps.caches.open(names.pages);
    const snapshot = await pages.match(key);
    return snapshot === undefined ? offlinePage() : withSource(snapshot, "cache");
  }

  const indexUrl = `${deps.origin}/__ge/index`;

  /** Bumped by every purge: a response that started before it must not be stored for the next user. */
  let purgeEpoch = 0;
  let pagesQueue: Promise<unknown> = Promise.resolve();
  let staticQueue: Promise<unknown> = Promise.resolve();

  /** Promise mutex: the page cache and its index are read-modify-write, so one operation runs at a time. */
  function serialize<T>(queue: "pages" | "static", task: () => Promise<T>): Promise<T> {
    const previous = queue === "pages" ? pagesQueue : staticQueue;
    const run = previous.then(task, task);
    const settled = run.catch(ignore);
    if (queue === "pages") pagesQueue = settled;
    else staticQueue = settled;
    return run;
  }

  async function readIndex(pages: SwCache): Promise<PagesIndex> {
    const stored = await pages.match(indexUrl);
    if (stored === undefined) return {};
    try {
      return parsePagesIndex(await stored.json());
    } catch {
      return {};
    }
  }

  async function writeIndex(pages: SwCache, index: PagesIndex): Promise<void> {
    await pages.put(indexUrl, new Response(JSON.stringify(index), { headers: { "content-type": "application/json" } }));
  }

  /** Stores snapshots, marks them most recent (optionally pinning exactly them) and evicts what exceeds the caps. */
  function storePages(entries: ReadonlyArray<{ key: string; response: Response }>, epoch: number, pin: boolean): Promise<void> {
    return serialize("pages", async () => {
      if (epoch !== purgeEpoch) return;
      const pages = await deps.caches.open(names.pages);
      let index = await readIndex(pages);
      const now = deps.now();
      for (const { key, response } of entries) {
        await pages.put(key, response);
        index = touchEntry(index, key, now);
      }
      if (pin) index = pinOnly(index, entries.map((entry) => entry.key));
      const evicted = planEviction(index);
      await Promise.all(evicted.map((key) => pages.delete(key)));
      await writeIndex(pages, removeEntries(index, evicted));
    });
  }

  function purgePages(): Promise<void> {
    purgeEpoch += 1;
    return serialize("pages", async () => {
      const stale = (await deps.caches.keys()).filter(isPagesCache);
      await Promise.all(stale.map((name) => deps.caches.delete(name)));
    });
  }

  /** Static assets are public and immutable: trim the cache oldest first once it grows past its cap. */
  function storeStatic(request: string | Request, response: Response): Promise<void> {
    return serialize("static", async () => {
      const cache = await deps.caches.open(names.static);
      await cache.put(request, response);
      const keys = (await cache.keys()).map((entry) => entry.url);
      await Promise.all(planStaticEviction(keys).map((url) => cache.delete(url)));
    });
  }

  /** An asset already stored is only re-put (no network) so a warm-up keeps the console's assets the newest. */
  async function warmAsset(url: string): Promise<void> {
    const cache = await deps.caches.open(names.static);
    const stored = await cache.match(url);
    if (stored !== undefined) {
      await serialize("static", async () => {
        await cache.delete(url);
        await cache.put(url, stored);
      });
      return;
    }
    const response = await deps.fetch(url);
    if (response.ok && !response.redirected) await storeStatic(url, response);
  }

  async function warmPages(urls: readonly string[]): Promise<void> {
    const epoch = purgeEpoch;
    const fetched = await Promise.all(
      urls.map(async (url) => {
        try {
          const absolute = new URL(url, deps.origin).href;
          const key = pageCacheKey(absolute);
          const response = await deps.fetch(absolute, {
            redirect: "manual",
            credentials: "same-origin",
            headers: { accept: "text/html" },
          });
          if (key === null || !isCacheable(responseFacts("GET", absolute, response))) return null;
          return { key, response, html: await response.clone().text() };
        } catch {
          return null;
        }
      }),
    );
    const pages = fetched.filter((page) => page !== null);
    if (pages.length === 0) return;
    await storePages(
      pages.map(({ key, response }) => ({ key, response })),
      epoch,
      true,
    );
    const assets = [...new Set(pages.flatMap((page) => extractStaticAssets(page.html)))].map((path) => `${deps.origin}${path}`);
    await forEachPooled(assets, WARM_CONCURRENCY, warmAsset);
  }

  async function pageResponse(event: FetchEventLike, key: string): Promise<Response> {
    const { request } = event;
    const epoch = purgeEpoch;
    let storing: Promise<void> = Promise.resolve();
    const network = deps.fetch(request).then((response) => {
      if (isCacheable(responseFacts(request.method, request.url, response))) storing = storePages([{ key, response: response.clone() }], epoch, false);
      return response;
    });
    // The network answer keeps refreshing the snapshot even when the page was already served from the cache.
    event.waitUntil(network.then(() => storing, ignore));

    let handle: unknown;
    const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
      handle = deps.setTimeout(() => resolve(TIMED_OUT), NETWORK_TIMEOUT_MS);
    });
    try {
      const winner = await Promise.race([network, timeout]);
      if (winner !== TIMED_OUT) return winner;
      const pages = await deps.caches.open(names.pages);
      const snapshot = await pages.match(key);
      if (snapshot !== undefined) return withSource(snapshot, "cache");
      // Nothing stored: a slow answer is better than the offline page.
      return await network;
    } catch {
      return snapshotOrOffline(key);
    } finally {
      deps.clearTimeout(handle);
    }
  }

  async function navigationFallback(request: Request): Promise<Response> {
    try {
      return await deps.fetch(request);
    } catch {
      return offlinePage();
    }
  }

  async function staticResponse(event: FetchEventLike): Promise<Response> {
    const { request } = event;
    const cache = await deps.caches.open(names.static);
    const hit = await cache.match(request);
    if (hit !== undefined) return hit;
    const response = await deps.fetch(request);
    if (response.ok && !response.redirected) {
      event.waitUntil(storeStatic(request, response.clone()));
    }
    return response;
  }

  async function shellResponse(event: FetchEventLike): Promise<Response> {
    const { request } = event;
    const cache = await deps.caches.open(names.shell);
    const cached = await cache.match(request);
    const refresh = deps.fetch(request).then(async (response) => {
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    });
    if (cached === undefined) return refresh;
    event.waitUntil(refresh.catch(ignore));
    return cached;
  }

  return {
    onInstall(event) {
      event.waitUntil(
        (async () => {
          const response = await deps.fetch(offlineUrl, { cache: "reload" });
          if (!response.ok) throw new Error(`offline page unavailable (${response.status})`);
          const shell = await deps.caches.open(names.shell);
          await shell.put(offlineUrl, response);
        })(),
      );
    },

    onActivate(event) {
      const keep = new Set(Object.values(names));
      event.waitUntil(
        (async () => {
          const stale = (await deps.caches.keys()).filter((name) => isAppCache(name) && !keep.has(name));
          await Promise.all(stale.map((name) => deps.caches.delete(name)));
          await deps.claimClients();
        })(),
      );
    },

    onFetch(event) {
      const { request } = event;
      const route = classifyRequest({
        method: request.method,
        url: request.url,
        selfOrigin: deps.origin,
        mode: request.mode,
        headers: requestHeaders(request),
      });
      switch (route.kind) {
        case "passthrough":
          // Loading /entrar means logged out (or a session that expired): nothing personal may stay on the device.
          if (route.purge === true) event.waitUntil(purgePages());
          return;
        case "static":
          event.respondWith(staticResponse(event));
          return;
        case "shell":
          event.respondWith(shellResponse(event));
          return;
        case "page":
          event.respondWith(pageResponse(event, route.key));
          return;
        case "navigation-fallback":
          event.respondWith(navigationFallback(request));
          return;
      }
    },

    onMessage(event) {
      const message = parseSwMessage(event.data);
      if (message === null) return;
      event.waitUntil(message.type === "ge:purge" ? purgePages() : warmPages(message.urls));
    },
  };
}
