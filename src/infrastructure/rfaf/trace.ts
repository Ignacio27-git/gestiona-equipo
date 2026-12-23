import { parse, type HTMLElement } from "node-html-parser";

import { ImporterError } from "@/application/importer/team-importer";

import { ALLOWED_HOST } from "./request-policy";
import { cleanText, normalizeName } from "./text";

// Diagnostic trace of one RFAF import (step 3.4, D-53). Everything that leaves this folder as a trace
// event is built here from a closed allowlist: status codes, sanitized paths, sizes, counts, booleans,
// fixed vocabulary and a short redacted title. Never a body, a header value, a cookie, a query value,
// a name or any text of the page beyond the title. The adapter stays sink-agnostic: it only calls the
// `onTrace` it is given; the composition decides where (and whether) the events are written.
// Step 3.5 (D-54) adds one boolean to the allowlist: `repeat: true` on the hop of the single session repeat.
// Step 3.6 (D-55) adds header names, cookie names and a closed allowlist of header values; never other values or cookie attributes.

/** Structure of a page as numbers and booleans, so a failed parse can be explained without its text. */
export interface PageMarkers {
  tables: number;
  forms: number;
  passwordInputs: number;
  teamNameSpan: boolean;
  playersTable: boolean;
  jornadaTables: number;
}

export type RfafParserName = "squad" | "calendar" | "fixtures";

export type RfafTraceEvent =
  | {
      kind: "hop";
      /** 0-based position of the request within the import (redirect hops count). */
      hop: number;
      path: string;
      status: number;
      contentType: string | null;
      bytes: number | null;
      setCookie: boolean;
      /** Sanitized same-host redirect target; null for anything else. */
      location: string | null;
      /** Hostname only, when a redirect leaves the RFAF host. */
      locationHost?: string;
      /** Only on the one request repeated after an empty 200 with a session cookie (D-54); absent everywhere else. */
      repeat?: true;
      /** Names of the response headers (D-55): lowercase, sorted, at most 30. Never their values. */
      headers: string[];
      /** Names of the cookies set by the response (D-55). Never their values or attributes. */
      cookies: string[];
      /** Sanitized values of the closed header list; absent when none of those headers is present. */
      headerValues?: Partial<Record<RfafHeaderValueName, string>>;
    }
  | { kind: "transport"; hop: number; path: string; error: string; code: string | null }
  | {
      kind: "parse";
      parser: RfafParserName;
      reason: string;
      title: string | null;
      markers: PageMarkers;
      rounds?: number;
      matches?: number;
    };

export type RfafTraceSink = (event: RfafTraceEvent) => void;

const MAX_PATHNAME = 120;
const MAX_PATH = 200;
const MAX_TITLE = 80;
const MAX_HOSTNAME = 100;
const TOKEN = /^[A-Za-z0-9_.-]{1,40}$/;
const TEAM_PLACEHOLDER = "[team]";
const NAME = /^[a-z0-9_.-]{1,40}$/;
const HEADER_VALUE = /^[a-z0-9 ._/;:()-]+$/;
export const MAX_NAMES = 30;
export const MAX_HEADER_VALUE = 60;

/** The only response headers whose (sanitized) value may appear in a hop event (D-55). */
export const HEADER_VALUE_NAMES = ["server", "via", "x-powered-by", "content-length", "x-cache", "x-served-by", "cf-ray"] as const;
export type RfafHeaderValueName = (typeof HEADER_VALUE_NAMES)[number];

/** Pathname plus the sorted, de-duplicated query parameter NAMES. Values, host, userinfo and fragment never appear. */
export function safePath(url: URL): string {
  const names = [...new Set(url.searchParams.keys())].sort();
  const query = names.length === 0 ? "" : `?${names.join("&")}`;
  return `${url.pathname.slice(0, MAX_PATHNAME)}${query}`.slice(0, MAX_PATH);
}

/** Lowercased, trimmed, valid, unique and sorted names; an invalid name is dropped (never cut) and only the first 30 stay. */
export function safeNames(raw: Iterable<string>): string[] {
  const names = new Set<string>();
  for (const item of raw) {
    const name = item.trim().toLowerCase();
    if (NAME.test(name)) names.add(name);
  }
  return [...names].sort().slice(0, MAX_NAMES);
}

/** Cookie NAMES from Set-Cookie entries: the text before the first `;`, then before the first `=`. Values and attributes never appear. */
export function cookieNames(setCookie: readonly string[]): string[] {
  const names: string[] = [];
  for (const entry of setCookie) {
    const pair = entry.split(";")[0] as string;
    const equals = pair.indexOf("=");
    if (equals !== -1) names.push(pair.slice(0, equals));
  }
  return safeNames(names);
}

/** Values of the closed header list: lowercased, trimmed, and `invalid` unless they fit the safe charset and length. */
export function safeHeaderValues(headers: Pick<Headers, "get">): Partial<Record<RfafHeaderValueName, string>> | undefined {
  const values: Partial<Record<RfafHeaderValueName, string>> = {};
  let found = false;
  for (const name of HEADER_VALUE_NAMES) {
    const raw = headers.get(name);
    if (raw === null) continue;
    found = true;
    const value = raw.trim().toLowerCase();
    values[name] = value.length <= MAX_HEADER_VALUE && HEADER_VALUE.test(value) && !value.includes("=") && !value.includes("@") ? value : "invalid";
  }
  return found ? values : undefined;
}

/** What a redirect `Location` may reveal: a same-host path with query names, or only the foreign hostname. */
export function describeRedirect(location: string | null, base: URL): { location: string | null; locationHost?: string } {
  if (location === null) return { location: null };
  let target: URL;
  try {
    target = new URL(location, base);
  } catch {
    return { location: "invalid" };
  }
  if (target.hostname === "") return { location: "invalid" };
  if (target.hostname === ALLOWED_HOST) return { location: safePath(target) };
  return { location: null, locationHost: target.hostname.slice(0, MAX_HOSTNAME) };
}

/** A short identifier (error name, error code) or null: free text can carry data, so it is never passed through. */
export function safeToken(value: unknown): string | null {
  return typeof value === "string" && TOKEN.test(value) ? value : null;
}

/** One character as `normalizeName` would see it, so redaction matches by case and accent like the parsers do. */
function foldChar(char: string): string {
  return char
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .toLowerCase();
}

/** Replaces every occurrence of a known team name (case and accent blind) by `[team]`. */
function redactNames(text: string, names: readonly string[]): string {
  const chars = Array.from(text);
  let folded = "";
  const origin: number[] = [];
  chars.forEach((char, index) => {
    for (const piece of foldChar(char)) {
      folded += piece;
      origin.push(index);
    }
  });
  const ranges: Array<[number, number]> = [];
  for (const name of names) {
    const needle = normalizeName(name);
    if (needle === "") continue;
    for (let from = folded.indexOf(needle); from !== -1; from = folded.indexOf(needle, from + needle.length)) {
      ranges.push([origin[from] as number, (origin[from + needle.length - 1] as number) + 1]);
    }
  }
  if (ranges.length === 0) return text;
  ranges.sort((a, b) => a[0] - b[0]);
  let out = "";
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (end <= cursor) continue;
    out += chars.slice(cursor, Math.max(start, cursor)).join("") + TEAM_PLACEHOLDER;
    cursor = end;
  }
  return out + chars.slice(cursor).join("");
}

/** The page title, whitespace collapsed, known team names replaced by `[team]` and cut to 80 characters. */
export function sanitizeTitle(raw: string | undefined, redact: readonly string[]): string | null {
  if (raw === undefined) return null;
  const clean = cleanText(raw);
  if (clean === "") return null;
  return redactNames(clean, redact).slice(0, MAX_TITLE);
}

function markersOf(root: HTMLElement): PageMarkers {
  const tables = root.querySelectorAll("table");
  const firstHeader = (table: HTMLElement) => cleanText(table.querySelector("th")?.text ?? "");
  return {
    tables: tables.length,
    forms: root.querySelectorAll("form").length,
    passwordInputs: root.querySelectorAll("input").filter((input) => input.getAttribute("type")?.toLowerCase() === "password").length,
    teamNameSpan: cleanText(root.querySelector("span.la_roja_regular_titulo1")?.text ?? "") !== "",
    playersTable: tables.some((table) => /^Jugadores\b/.test(firstHeader(table))),
    jornadaTables: tables.filter((table) => /^Jornada\s+\d+/.test(firstHeader(table))).length,
  };
}

/** Same structural checks the parsers make, reported as counts and booleans. Never any text from the page. */
export function pageMarkers(html: string): PageMarkers {
  return markersOf(parse(html));
}

/**
 * Runs a parser step and, when it fails with an ImporterError, reports one `parse` event before rethrowing the
 * very same error. Markers and title are computed only on failure; any problem while reporting is swallowed.
 */
export function traced<T>(
  sink: RfafTraceSink | undefined,
  parser: RfafParserName,
  html: string,
  redact: readonly string[],
  run: () => T,
  extra?: () => { rounds?: number; matches?: number },
): T {
  try {
    return run();
  } catch (error) {
    if (sink !== undefined && error instanceof ImporterError) {
      try {
        const root = parse(html);
        sink({
          kind: "parse",
          parser,
          reason: error.reason,
          title: sanitizeTitle(root.querySelector("title")?.text, redact),
          markers: markersOf(root),
          ...extra?.(),
        });
      } catch {
        // Diagnostics never change the outcome of an import (RID-9).
      }
    }
    throw error;
  }
}
