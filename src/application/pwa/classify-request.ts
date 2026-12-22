import { pageCacheKey } from "@/application/pwa/page-cache-key";
import { isFamilyLinkPage, isUnder } from "@/application/pwa/paths";

/** Plain facts about a request: no DOM, no `Request` object, no clock. Header names are lowercase. */
export interface RequestFacts {
  readonly method: string;
  readonly url: string;
  readonly selfOrigin: string;
  readonly mode: string;
  readonly headers: Readonly<Record<string, string>>;
}

export type Route =
  | { readonly kind: "passthrough"; readonly purge?: true }
  | { readonly kind: "static" }
  | { readonly kind: "shell" }
  | { readonly kind: "page"; readonly key: string }
  | { readonly kind: "navigation-fallback" };

const PASSTHROUGH: Route = { kind: "passthrough" };
const PURGE: Route = { kind: "passthrough", purge: true };

const SHELL_PREFIXES = ["/fonts", "/icons"];
const PASSTHROUGH_PREFIXES = ["/_next/image", "/splash"];

/** Decides how the service worker treats one request. Anything it does not recognise is left to the network. */
export function classifyRequest(request: RequestFacts): Route {
  if (request.method.toUpperCase() !== "GET") return PASSTHROUGH;

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return PASSTHROUGH;
  }
  if (url.origin !== request.selfOrigin) return PASSTHROUGH;

  // RSC payloads are never cached: they carry the same private data and a different shape (D-48).
  if (url.searchParams.has("_rsc") || "rsc" in request.headers || "next-router-prefetch" in request.headers) {
    return PASSTHROUGH;
  }

  const { pathname } = url;
  if (pathname === "/sw.js" || PASSTHROUGH_PREFIXES.some((prefix) => isUnder(pathname, prefix))) return PASSTHROUGH;
  if (isUnder(pathname, "/entrar")) return PURGE;
  if (isUnder(pathname, "/_next/static")) return { kind: "static" };
  if (pathname === "/manifest.webmanifest" || SHELL_PREFIXES.some((prefix) => isUnder(pathname, prefix))) {
    return { kind: "shell" };
  }

  if (request.mode !== "navigate") return PASSTHROUGH;
  if (isFamilyLinkPage(pathname)) return PASSTHROUGH;
  if (isUnder(pathname, "/equipos")) {
    const key = pageCacheKey(request.url);
    return key === null ? PASSTHROUGH : { kind: "page", key };
  }
  return { kind: "navigation-fallback" };
}
