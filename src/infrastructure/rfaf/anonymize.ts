import { parse } from "node-html-parser";

import { decodeLatin9, encodeLatin9 } from "./decode";

// Turns raw RFAF captures into committable fixtures (TI-7): every person name becomes
// "Player NN" / "Staff NN" wherever it appears (text, attributes, URLs), person ids get fake
// values and session ids are removed. Club names and shirt numbers are kept. The
// selectors that locate people come from the live structure (task 3.2/3.3).

export interface PersonSelector {
  selector: string;
  kind: "player" | "staff";
}

export interface AnonymizeConfig {
  personSelectors: PersonSelector[];
  /** Query parameters holding a person id: values are replaced by fake sequential ones. */
  personIdParams: string[];
  /** Session parameters (query or path): removed. */
  sessionParams: string[];
  /** Contact data that is not a name (private emails, phone numbers, street addresses). */
  redactions?: Redaction[];
}

export interface Redaction {
  /** Must carry the global flag. */
  pattern: RegExp;
  replacement: string;
}

export interface Anonymizer {
  /** Learns names and ids from every page first, then rewrites them all consistently. */
  anonymizeAll(pages: string[]): string[];
  anonymizeBytes(pages: Uint8Array[]): Uint8Array[];
}

const FIRST_FAKE_ID = 1000;
const LETTER_BOUNDARY_BEFORE = "(?<![\\p{L}\\p{N}])";
const LETTER_BOUNDARY_AFTER = "(?![\\p{L}\\p{N}])";
const SPACE = "(?:\\s|&nbsp;|&#160;|&#xa0;)+";
const URL_SPACE = "(?:%20|\\+)+";

const COMBINING_ENTITY: Record<string, string> = {
  "̀": "grave",
  "́": "acute",
  "̂": "circ",
  "̃": "tilde",
  "̈": "uml",
  "̧": "cedil",
  "̊": "ring",
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const baseLetter = (character: string) => character.normalize("NFD")[0] ?? character;
const isAsciiLetter = (character: string) => /^[A-Za-z]$/.test(character);

/** For each ASCII letter, every spelling a page may use for it: plain, accented, entities. */
const LETTER_FORMS: ReadonlyMap<string, string[]> = (() => {
  const forms = new Map<string, string[]>();
  for (let code = 0x41; code <= 0x7a; code += 1) {
    const letter = String.fromCharCode(code);
    if (isAsciiLetter(letter)) forms.set(letter.toLowerCase(), [escapeRegex(letter)]);
  }
  for (let code = 0xc0; code <= 0xff; code += 1) {
    const character = String.fromCharCode(code);
    const [base, mark] = character.normalize("NFD");
    if (base === undefined || mark === undefined || !isAsciiLetter(base)) continue;
    const entity = COMBINING_ENTITY[mark];
    const list = forms.get(base.toLowerCase());
    if (!list) continue;
    list.push(character, `&#${code};`, `&#x${code.toString(16)};`);
    if (entity) list.push(`&${base}${entity};`);
  }
  return forms;
})();

const normalizeKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

function textTokenPattern(token: string): string {
  return [...token]
    .map((character) => {
      const forms = LETTER_FORMS.get(baseLetter(character).toLowerCase());
      return forms ? `(?:${forms.join("|")})` : escapeRegex(character);
    })
    .join("");
}

function percentEncodeLatin9(token: string): string {
  return [...token]
    .map((character) =>
      /^[A-Za-z0-9\-_.~]$/.test(character)
        ? character
        : `%${(encodeLatin9(character)[0] ?? 0).toString(16).toUpperCase().padStart(2, "0")}`,
    )
    .join("");
}

function nameRegexes(name: string): [RegExp, RegExp, RegExp] {
  const tokens = name.split(/\s+/).filter((token) => token !== "");
  const wrap = (body: string) =>
    new RegExp(`${LETTER_BOUNDARY_BEFORE}${body}${LETTER_BOUNDARY_AFTER}`, "giu");
  const urlBody = (encode: (token: string) => string) =>
    tokens.map((token) => escapeRegex(encode(token))).join(URL_SPACE);
  return [
    wrap(tokens.map(textTokenPattern).join(SPACE)),
    wrap(urlBody((token) => encodeURIComponent(token))),
    wrap(urlBody(percentEncodeLatin9)),
  ];
}

const paramPattern = (names: string[]) => names.map(escapeRegex).join("|");

export function createAnonymizer(config: AnonymizeConfig): Anonymizer {
  const placeholders = new Map<string, { name: string; replacement: string }>();
  const counters = { player: 0, staff: 0 };
  const fakeIds = new Map<string, string>();

  const learnName = (raw: string, kind: PersonSelector["kind"]) => {
    const name = raw.replace(/[\s ]+/g, " ").trim();
    const key = normalizeKey(name);
    if (key === "" || placeholders.has(key)) return;
    counters[kind] += 1;
    const label = kind === "player" ? "Player" : "Staff";
    placeholders.set(key, { name, replacement: `${label} ${String(counters[kind]).padStart(2, "0")}` });
  };

  const idPattern =
    config.personIdParams.length === 0
      ? null
      : new RegExp(`((?:[?&;]|&amp;)(?:${paramPattern(config.personIdParams)})=)([^&"'#\\s<;]+)`, "gi");

  const learnIds = (html: string) => {
    if (idPattern === null) return;
    for (const match of html.matchAll(idPattern)) {
      const value = match[2] as string;
      if (!fakeIds.has(value)) fakeIds.set(value, String(FIRST_FAKE_ID + fakeIds.size + 1));
    }
  };

  const sessionPath =
    config.sessionParams.length === 0
      ? null
      : new RegExp(`(?<!&amp);(?:${paramPattern(config.sessionParams)})=[^?&"'#\\s<;]*`, "gi");
  const sessionQuery =
    config.sessionParams.length === 0
      ? null
      : new RegExp(`(\\?|&amp;|&)(?:${paramPattern(config.sessionParams)})=[^&"'#\\s<]*(&amp;|&)?`, "gi");

  const stripSessions = (html: string) => {
    let out = sessionPath ? html.replace(sessionPath, "") : html;
    if (sessionQuery) {
      out = out.replace(sessionQuery, (_match, separator: string, trailing: string | undefined) =>
        trailing === undefined ? "" : separator === "?" ? "?" : separator,
      );
    }
    return out;
  };

  const rewrite = (html: string) => {
    let out = stripSessions(html);
    for (const { pattern, replacement } of config.redactions ?? []) out = out.replace(pattern, replacement);
    if (idPattern) {
      out = out.replace(
        idPattern,
        (_match, prefix: string, value: string) => `${prefix}${fakeIds.get(value) ?? value}`,
      );
    }
    // Longest names first so a short name never splits a longer one.
    const ordered = [...placeholders.values()].sort((a, b) => b.name.length - a.name.length);
    for (const { name, replacement } of ordered) {
      const [text, utf8Url, latin9Url] = nameRegexes(name);
      const encoded = encodeURIComponent(replacement);
      out = out.replace(text, replacement).replace(utf8Url, encoded).replace(latin9Url, encoded);
    }
    return out;
  };

  const anonymizeAll = (pages: string[]) => {
    for (const html of pages) {
      const root = parse(html);
      for (const { selector, kind } of config.personSelectors) {
        for (const element of root.querySelectorAll(selector)) learnName(element.text, kind);
      }
      learnIds(html);
    }
    return pages.map(rewrite);
  };

  return {
    anonymizeAll,
    anonymizeBytes: (pages) => anonymizeAll(pages.map((bytes) => decodeLatin9(bytes))).map(encodeLatin9),
  };
}
