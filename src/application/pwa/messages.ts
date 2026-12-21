import { classifyRequest } from "@/application/pwa/classify-request";

/** What pages may ask the service worker to do. The worker is the only writer of the caches. */
export type SwMessage = { readonly type: "ge:warm"; readonly urls: string[] } | { readonly type: "ge:purge" };

export const MAX_WARM_URLS = 2;

const SELF = "https://self.invalid";

/** A warm-up URL must be a same-origin page the worker would snapshot anyway. */
function isWarmablePage(url: string): boolean {
  let absolute: URL;
  try {
    absolute = new URL(url, SELF);
  } catch {
    return false;
  }
  const route = classifyRequest({ method: "GET", url: absolute.href, selfOrigin: SELF, mode: "navigate", headers: {} });
  return route.kind === "page";
}

/** Validates an untrusted `postMessage` payload. Anything unexpected is dropped (null). */
export function parseSwMessage(data: unknown): SwMessage | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const { type, urls } = data as { type?: unknown; urls?: unknown };
  if (type === "ge:purge") return { type: "ge:purge" };
  if (type !== "ge:warm" || !Array.isArray(urls)) return null;
  if (urls.length === 0 || urls.length > MAX_WARM_URLS) return null;
  if (!urls.every((url): url is string => typeof url === "string" && isWarmablePage(url))) return null;
  return { type: "ge:warm", urls: [...urls] };
}
