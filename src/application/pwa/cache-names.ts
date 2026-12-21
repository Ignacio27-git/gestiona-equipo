/** Every cache the app owns starts with this prefix, so activation can tell its caches from foreign ones. */
export const CACHE_PREFIX = "ge-";

/** Schema version of the cache layout. Bump it only when the stored shape changes (D-48). */
export const CACHE_SCHEMA_VERSION = "v1";

export interface CacheNames {
  /** Offline page, fonts, icons and the manifest. */
  readonly shell: string;
  /** Versioned `/_next/static` assets: public, cache-first. */
  readonly static: string;
  /** Personal HTML snapshots: purged on logout. */
  readonly pages: string;
}

export function cacheNames(version: string = CACHE_SCHEMA_VERSION): CacheNames {
  return {
    shell: `${CACHE_PREFIX}shell-${version}`,
    static: `${CACHE_PREFIX}static-${version}`,
    pages: `${CACHE_PREFIX}pages-${version}`,
  };
}

export function isAppCache(name: string): boolean {
  return name.startsWith(CACHE_PREFIX);
}

/** Matches the page cache of any schema version, so a purge also reaches caches left by an older worker. */
export function isPagesCache(name: string): boolean {
  return name.startsWith(`${CACHE_PREFIX}pages-`);
}
