/** Assets fetched per warm-up (a Next page references a few dozen chunks). */
export const WARM_ASSET_LIMIT = 60;

/** Static cache cap, trimmed oldest first. */
export const STATIC_LIMIT = 400;

// Absolute `/_next/static/...` references, plus the relative `"static/chunks/..."` strings of the Turbopack runtime.
const STATIC_REFERENCE = /(?:\/_next\/|["'])static\/([\w\-./~%@]*\.\w+)/g;

/** Versioned assets a rendered page needs, as absolute paths without duplicates. */
export function extractStaticAssets(html: string, limit: number = WARM_ASSET_LIMIT): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(STATIC_REFERENCE)) {
    found.add(`/_next/static/${match[1]}`);
    if (found.size >= limit) break;
  }
  return [...found];
}

/** Keys to delete from an oldest-to-newest list so that at most `limit` remain. */
export function planStaticEviction(keys: readonly string[], limit: number = STATIC_LIMIT): string[] {
  return keys.slice(0, Math.max(0, keys.length - limit));
}
