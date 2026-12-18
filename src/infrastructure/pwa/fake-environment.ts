import { vi } from "vitest";

import type { ExtendableEventLike, FetchEventLike, MessageEventLike, ServiceWorkerDeps, SwCache, SwCacheStorage } from "@/infrastructure/pwa/sw-types";

export const ORIGIN = "https://app.example.test";

const urlOf = (request: string | Request): string => (typeof request === "string" ? request : request.url);

export class FakeCache implements SwCache {
  readonly entries = new Map<string, Response>();

  async match(request: string | Request): Promise<Response | undefined> {
    return this.entries.get(urlOf(request))?.clone();
  }

  async put(request: string | Request, response: Response): Promise<void> {
    const key = urlOf(request);
    // Like a real cache, an overwritten entry keeps no old position: re-putting moves it to the end.
    this.entries.delete(key);
    this.entries.set(key, response);
  }

  async delete(request: string | Request): Promise<boolean> {
    return this.entries.delete(urlOf(request));
  }

  async keys(): Promise<ReadonlyArray<{ readonly url: string }>> {
    return [...this.entries.keys()].map((url) => ({ url }));
  }

  urls(): string[] {
    return [...this.entries.keys()];
  }
}

export class FakeCacheStorage implements SwCacheStorage {
  readonly stores = new Map<string, FakeCache>();

  async open(name: string): Promise<SwCache> {
    return this.cache(name);
  }

  cache(name: string): FakeCache {
    let store = this.stores.get(name);
    if (store === undefined) {
      store = new FakeCache();
      this.stores.set(name, store);
    }
    return store;
  }

  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
}

interface ResponseOptions {
  status?: number;
  body?: string;
  contentType?: string;
  type?: ResponseType;
  redirected?: boolean;
}

/** A response with the properties the runtime inspects; `new Response()` cannot set `type` or `redirected`. */
export function makeResponse({ status = 200, body = "", contentType = "text/html; charset=utf-8", type = "basic", redirected = false }: ResponseOptions = {}): Response {
  const response = new Response(status === 204 ? null : body, { status, headers: { "content-type": contentType } });
  Object.defineProperty(response, "type", { value: type });
  Object.defineProperty(response, "redirected", { value: redirected });
  return response;
}

/** `Response.clone()` drops the `type` and `redirected` the fakes define, so copy them across. */
export function cloneResponse(response: Response): Response {
  const copy = response.clone();
  Object.defineProperty(copy, "type", { value: response.type });
  Object.defineProperty(copy, "redirected", { value: response.redirected });
  return copy;
}

export const html = (body: string, options: ResponseOptions = {}): Response => makeResponse({ ...options, body });

/** A navigation request: `new Request()` cannot be constructed with mode "navigate". */
export function navigation(path: string, headers: Record<string, string> = {}): Request {
  const request = new Request(`${ORIGIN}${path}`, { headers });
  Object.defineProperty(request, "mode", { value: "navigate" });
  return request;
}

export function subresource(path: string, init: RequestInit = {}): Request {
  return new Request(`${ORIGIN}${path}`, init);
}

type Responder = (request: Request) => Response | Promise<Response>;

export interface FakeEnvironment {
  deps: ServiceWorkerDeps;
  caches: FakeCacheStorage;
  fetch: ReturnType<typeof vi.fn<ServiceWorkerDeps["fetch"]>>;
  /** Registers the answer for a path (or full URL). */
  respond(path: string, responder: Responder | Response): void;
  /** Network down: every fetch rejects. */
  goOffline(): void;
  goOnline(): void;
  clock: { now: number };
  claimed: { count: number };
}

export function createFakeEnvironment(): FakeEnvironment {
  const caches = new FakeCacheStorage();
  const routes = new Map<string, Responder>();
  const clock = { now: 1_000 };
  const claimed = { count: 0 };
  let online = true;

  const fetch = vi.fn<ServiceWorkerDeps["fetch"]>(async (input) => {
    if (!online) throw new TypeError("Failed to fetch");
    const url = new URL(urlOf(input), ORIGIN);
    const responder = routes.get(url.href) ?? routes.get(url.pathname);
    if (responder === undefined) return makeResponse({ status: 404, body: "not found" });
    const request = typeof input === "string" ? new Request(url) : input;
    return responder(request);
  });

  const deps: ServiceWorkerDeps = {
    caches,
    fetch,
    now: () => clock.now,
    setTimeout: (callback, milliseconds) => setTimeout(callback, milliseconds),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    origin: ORIGIN,
    claimClients: async () => {
      claimed.count += 1;
    },
  };

  return {
    deps,
    caches,
    fetch,
    respond: (path, responder) => {
      routes.set(path, typeof responder === "function" ? responder : () => cloneResponse(responder));
    },
    goOffline: () => {
      online = false;
    },
    goOnline: () => {
      online = true;
    },
    clock,
    claimed,
  };
}

export interface FakeExtendableEvent extends ExtendableEventLike {
  readonly pending: Promise<unknown>[];
  settled(): Promise<void>;
}

function extendable<T extends object>(extra: T): T & FakeExtendableEvent {
  const pending: Promise<unknown>[] = [];
  return {
    ...extra,
    pending,
    waitUntil: (promise) => {
      pending.push(promise);
    },
    settled: async () => {
      await Promise.allSettled(pending);
    },
  };
}

export const lifecycleEvent = (): FakeExtendableEvent => extendable({});

export interface FakeFetchEvent extends FetchEventLike, FakeExtendableEvent {
  /** The promise handed to respondWith, or null when the worker left the request alone. */
  responded: Promise<Response> | null;
}

export function fetchEvent(request: Request): FakeFetchEvent {
  const event = extendable({ request, responded: null as Promise<Response> | null }) as FakeFetchEvent;
  (event as { respondWith: FetchEventLike["respondWith"] }).respondWith = (promise) => {
    event.responded = promise;
  };
  return event;
}

export const messageEvent = (data: unknown): MessageEventLike & FakeExtendableEvent => extendable({ data });
