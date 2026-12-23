import { ImporterError, type ImporterFailure } from "@/application/importer/team-importer";

import { createCookieJar } from "./cookie-jar";
import { decodeLatin9 } from "./decode";
import { ALLOWED_HOST, MAX_REQUESTS, MIN_INTERVAL_MS, buildUserAgent } from "./request-policy";
import { cookieNames, describeRedirect, safeHeaderValues, safeNames, safePath, safeToken, type RfafTraceEvent } from "./trace";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** What the capture hook sees: no request headers and no cookies, ever. */
export interface CapturedResponse {
  path: string;
  status: number;
  contentType: string | null;
  bytes: Uint8Array;
}

export interface RfafClientDeps {
  fetch: FetchLike;
  sleep(ms: number): Promise<void>;
  now(): number;
  contact: string | undefined;
  onResponse?(response: CapturedResponse): void;
  /** Diagnostic trace (step 3.4): one sanitized event per response or transport failure; never changes the outcome. */
  onTrace?(event: RfafTraceEvent): void;
  /** Overridable captcha detector; the default matches the usual widgets. */
  isCaptcha?(body: string): boolean;
}

export interface RfafPage {
  /** Final URL after same-host redirects. */
  url: string;
  body: string;
}

export interface RfafClient {
  get(urlOrPath: string): Promise<RfafPage>;
  /** Requests actually issued (redirect hops included, the aborting one too). */
  requestCount(): number;
}

const MANUAL_ENTRY = "use manual entry";
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
// Widget and challenge markers only: the real pages (checked 2026-12-09) never contain the bare
// word "captcha", and prose that mentions it must not abort an import.
const DEFAULT_CAPTCHA =
  /g-recaptcha|h-captcha|cf-turnstile|recaptcha\/api|hcaptcha\.com|challenges\.cloudflare\.com|<title>[^<]*captcha/i;

function fail(reason: ImporterFailure, message: string): ImporterError {
  return new ImporterError(reason, `${message}; ${MANUAL_ENTRY}`);
}

function resolveAllowed(urlOrPath: string, base?: string): URL {
  let url: URL;
  try {
    url = new URL(urlOrPath, base ?? `https://${ALLOWED_HOST}/`);
  } catch {
    throw fail("misconfigured", "Invalid RFAF URL");
  }
  if (url.protocol !== "https:" || url.hostname !== ALLOWED_HOST || url.port !== "") {
    throw fail("misconfigured", "Only https://" + ALLOWED_HOST + " may be requested");
  }
  return url;
}

/** Media type only (`text/html`): parameters such as the charset are dropped, odd values become null. */
function mediaType(header: string | null): string | null {
  const media = header?.split(";")[0]?.trim().toLowerCase();
  return media !== undefined && media.length <= 60 && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(media) ? media : null;
}

/** The `headerValues` field of a hop, or nothing at all when none of the closed-list headers is present (D-55). */
function headerValuesOf(headers: Headers): { headerValues?: ReturnType<typeof safeHeaderValues> } {
  const values = safeHeaderValues(headers);
  return values === undefined ? {} : { headerValues: values };
}

export function createRfafClient(deps: RfafClientDeps): RfafClient {
  const jar = createCookieJar();
  const isCaptcha = deps.isCaptcha ?? ((body: string) => DEFAULT_CAPTCHA.test(body));
  let issued = 0;
  let lastStart: number | null = null;
  let tail: Promise<unknown> = Promise.resolve();
  let aborted: ImporterError | null = null;

  /** Builds and emits one trace event; a failure while building or delivering it is swallowed (RID-9). */
  function trace(build: () => RfafTraceEvent): void {
    if (deps.onTrace === undefined) return;
    try {
      deps.onTrace(build());
    } catch {
      // Diagnostics never change the outcome of a request.
    }
  }

  async function issue(url: URL): Promise<Response> {
    if (issued >= MAX_REQUESTS) {
      throw fail("limit-exceeded", `More than ${MAX_REQUESTS} requests would be needed`);
    }
    if (lastStart !== null) {
      const remaining = MIN_INTERVAL_MS - (deps.now() - lastStart);
      if (remaining > 0) await deps.sleep(remaining);
    }
    lastStart = deps.now();
    issued += 1;
    const headers: Record<string, string> = {
      "User-Agent": buildUserAgent(deps.contact ?? ""),
      Accept: "text/html",
    };
    const cookie = jar.header();
    if (cookie !== null) headers.Cookie = cookie;
    try {
      return await deps.fetch(url.href, { headers, redirect: "manual" });
    } catch (error) {
      trace(() => {
        const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
        return {
          kind: "transport",
          hop: issued - 1,
          path: safePath(url),
          error: safeToken((error as { name?: unknown } | null)?.name) ?? "unknown",
          code: safeToken(cause?.code),
        };
      });
      throw fail("unavailable", "RFAF could not be reached");
    }
  }

  async function run(urlOrPath: string): Promise<RfafPage> {
    if (deps.contact === undefined || deps.contact.trim() === "") {
      throw fail("misconfigured", "RFAF_CONTACT is required");
    }
    let url = resolveAllowed(urlOrPath);
    // One session repeat per get() (D-54): `repeated` is spent once taken, `pendingRepeat` marks the request it issues.
    let repeated = false;
    let pendingRepeat = false;
    for (;;) {
      const isRepeat = pendingRepeat;
      pendingRepeat = false;
      const response = await issue(url);
      const setCookie = response.headers.getSetCookie();
      jar.capture(setCookie);
      const success = response.status >= 200 && response.status < 300;
      const bytes = success ? new Uint8Array(await response.arrayBuffer()) : null;
      const redirecting = REDIRECT_STATUSES.has(response.status);
      // Every response is reported before it decides the outcome, so redirects and refusals are never invisible.
      trace(() => ({
        kind: "hop",
        hop: issued - 1,
        path: safePath(url),
        status: response.status,
        contentType: mediaType(response.headers.get("content-type")),
        bytes: bytes === null ? null : bytes.length,
        setCookie: setCookie.length > 0,
        ...(redirecting ? describeRedirect(response.headers.get("location"), url) : { location: null }),
        ...(isRepeat ? { repeat: true as const } : {}),
        // The fingerprint is built inside the builder, so a sanitizer failure is swallowed like any trace failure (RID-9).
        headers: safeNames(response.headers.keys()),
        cookies: cookieNames(setCookie),
        ...headerValuesOf(response.headers),
      }));
      if (redirecting) {
        const location = response.headers.get("location");
        if (location === null) throw fail("unavailable", "RFAF sent a redirect without a target");
        url = resolveAllowed(location, url.href);
        continue;
      }
      if (response.status === 403 || response.status === 429) {
        throw fail("blocked", `RFAF refused the request (HTTP ${response.status})`);
      }
      if (bytes === null) {
        throw fail("unavailable", `RFAF answered HTTP ${response.status}`);
      }
      // An empty 200 that issued a session cookie is asked for again, once, at the same final URL and with that
      // cookie. It goes through issue() like any request, so spacing and the cap apply, and it is never captured.
      if (response.status === 200 && bytes.length === 0 && setCookie.length > 0 && !repeated) {
        repeated = true;
        pendingRepeat = true;
        continue;
      }
      deps.onResponse?.({
        path: url.pathname + url.search,
        status: response.status,
        contentType: response.headers.get("content-type"),
        bytes,
      });
      const body = decodeLatin9(bytes);
      if (isCaptcha(body)) throw fail("blocked", "RFAF asked for a captcha");
      return { url: url.href, body };
    }
  }

  return {
    get(urlOrPath) {
      // One request at a time: each call waits for the previous one to settle.
      const attempt = async () => {
        // A blocked or unavailable site ends the whole import: nothing more is sent.
        if (aborted !== null) throw aborted;
        try {
          return await run(urlOrPath);
        } catch (error) {
          if (error instanceof ImporterError && (error.reason === "blocked" || error.reason === "unavailable")) {
            aborted = error;
          }
          throw error;
        }
      };
      const result = tail.then(attempt, attempt);
      tail = result.catch(() => undefined);
      return result;
    },
    requestCount: () => issued,
  };
}
