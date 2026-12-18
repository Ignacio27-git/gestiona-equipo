/** A snapshot is stored per page: origin plus pathname, so query strings never multiply entries. */
export function pageCacheKey(url: string): string | null {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}
