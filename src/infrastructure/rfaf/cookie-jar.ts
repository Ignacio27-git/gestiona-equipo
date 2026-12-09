// Single-host, in-memory cookie jar: name=value only, no expiry or path handling.
// Values are never logged or exposed except through header() (RP-7).

export interface CookieJar {
  capture(setCookieHeaders: string[]): void;
  /** Value for the Cookie request header, or null when the jar is empty. */
  header(): string | null;
}

export function createCookieJar(): CookieJar {
  const cookies = new Map<string, string>();
  return {
    capture(setCookieHeaders) {
      for (const raw of setCookieHeaders) {
        const pair = raw.split(";")[0] ?? "";
        const separator = pair.indexOf("=");
        if (separator <= 0) continue;
        cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
      }
    },
    header() {
      if (cookies.size === 0) return null;
      return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    },
  };
}
