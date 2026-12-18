/**
 * The few service worker types the runtime needs. The `webworker` lib conflicts with the `dom` lib the app is
 * compiled with, so the worker is typed by what it uses; the real globals are structurally compatible.
 */
export interface SwCache {
  match(request: string | Request): Promise<Response | undefined>;
  put(request: string | Request, response: Response): Promise<void>;
  delete(request: string | Request): Promise<boolean>;
  keys(): Promise<ReadonlyArray<{ readonly url: string }>>;
}

export interface SwCacheStorage {
  open(name: string): Promise<SwCache>;
  keys(): Promise<string[]>;
  delete(name: string): Promise<boolean>;
}

export interface ExtendableEventLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}

export interface MessageEventLike extends ExtendableEventLike {
  readonly data: unknown;
}

/** Everything the worker takes from its environment, injected so tests run against fakes (no clock, no globals). */
export interface ServiceWorkerDeps {
  readonly caches: SwCacheStorage;
  readonly fetch: (input: string | Request, init?: RequestInit) => Promise<Response>;
  readonly now: () => number;
  readonly setTimeout: (callback: () => void, milliseconds: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
  /** Origin of the worker's scope, e.g. `https://app.example.test`. */
  readonly origin: string;
  readonly claimClients: () => Promise<void>;
}

/** The slice of `ServiceWorkerGlobalScope` the entry point binds. */
export interface SwGlobalScope {
  readonly caches: SwCacheStorage;
  readonly location: { readonly origin: string };
  readonly clients: { claim(): Promise<void> };
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEventLike) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEventLike) => void): void;
  addEventListener(type: "message", listener: (event: MessageEventLike) => void): void;
}
