import { pageCacheKey } from "@/application/pwa/page-cache-key";
import { isFamilyLinkPage, isUnder } from "@/application/pwa/paths";

/** Plain facts about a response and the request that produced it (no `Response` objects, D-04 style). */
export interface ResponseFacts {
  readonly method: string;
  readonly url: string;
  readonly ok: boolean;
  readonly type: string;
  readonly redirected: boolean;
  readonly contentType: string | null;
}

/**
 * A snapshot may be stored only when it is a successful, non-redirected HTML page of this origin. A response that was
 * redirected (an expired session sends the user to /entrar) or carries a one-off notice must never become a snapshot.
 * Cache-Control is deliberately ignored: Next sends no-store on dynamic pages (D-48).
 */
export function isCacheable(facts: ResponseFacts): boolean {
  if (facts.method.toUpperCase() !== "GET") return false;
  if (!facts.ok || facts.type !== "basic" || facts.redirected) return false;
  if (!(facts.contentType ?? "").toLowerCase().includes("text/html")) return false;
  if (pageCacheKey(facts.url) === null) return false;
  const parsed = new URL(facts.url);
  if (isUnder(parsed.pathname, "/entrar") || isUnder(parsed.pathname, "/admin")) return false;
  if (isUnder(parsed.pathname, "/familias") || isFamilyLinkPage(parsed.pathname)) return false;
  return !parsed.searchParams.has("aviso") && !parsed.searchParams.has("error");
}
