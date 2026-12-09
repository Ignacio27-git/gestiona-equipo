// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { parse } from "node-html-parser";
import { describe, expect, test } from "vitest";

import { RFAF_ANONYMIZE_CONFIG } from "./anonymize-config";
import { decodeLatin9 } from "./decode";

// Leak guards for the committed fixtures (TI-7). The structural checks run in CI; the raw-name
// check only runs on a machine that still has the gitignored raw captures.
const FIXTURES_DIR = join(__dirname, "__fixtures__");
const CAPTURES_DIR = join(process.cwd(), ".rfaf-captures");
const FIXTURE_FILES = ["calendar.html", "team.html"];

const bytesOf = (file: string) => new Uint8Array(readFileSync(join(FIXTURES_DIR, file)));
const textOf = (file: string) => decodeLatin9(bytesOf(file));
const cells = (html: string, selector: string) =>
  parse(html)
    .querySelectorAll(selector)
    .map((cell) => cell.text.replace(/[\s ]+/g, " ").trim());

describe("committed fixtures (TI-7)", () => {
  test.each(FIXTURE_FILES)("%s exists", (file) => {
    expect(existsSync(join(FIXTURES_DIR, file))).toBe(true);
  });

  test("every person on the team page is a placeholder", () => {
    const html = textOf("team.html");
    const players = cells(html, "table.table-hover.table-bordered td");
    const staff = cells(html, "table.table-bordered td").slice(players.length);
    expect(players).toHaveLength(11);
    for (const player of players) expect(player).toMatch(/^Player \d{2}$/);
    expect(staff).toHaveLength(2);
    for (const person of staff) expect(person).toMatch(/^Staff \d{2}$/);
  });

  test.each(FIXTURE_FILES)("%s has no session ids, private emails or phone numbers", (file) => {
    const html = textOf(file);
    expect(html).not.toMatch(/jsessionid|phpsessid/i);
    const emails = html.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
    for (const email of emails) expect(email).toMatch(/@(?:rfaf\.es|example\.test)$/);
    // 600000000 is the placeholder the anonymizer writes in place of a real number.
    expect(html).not.toMatch(/(?<![\d=])(?!600000000)[6-9]\d{8}(?!\d)/);
  });

  test("the team page keeps the club name and drops the street address", () => {
    const html = textOf("team.html");
    expect(html).toContain("MEDINA LAUXA");
    expect(html).not.toMatch(/Virgen de/);
  });

  test("accents survive as real ISO-8859-15 bytes (not UTF-8)", () => {
    const bytes = bytesOf("calendar.html");
    expect(decodeLatin9(bytes)).toContain("ATLÉTICO LA ZUBIA");
    expect([...bytes]).toContain(0xc9);
    expect(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)).toThrow();
  });
});

const rawFolders = existsSync(CAPTURES_DIR)
  ? readdirSync(CAPTURES_DIR).filter((entry) => existsSync(join(CAPTURES_DIR, entry, "team.html")))
  : [];

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s ]+/g, " ");

describe.skipIf(rawFolders.length === 0)("raw captures are absent from the fixtures (local only)", () => {
  test("no raw person name or name token of 4+ letters appears in any fixture", () => {
    // Only counts are asserted so a failure never prints a real name.
    const haystack = FIXTURE_FILES.map((file) => normalize(textOf(file))).join("\n");
    let namesChecked = 0;
    let leakedNames = 0;
    let leakedTokens = 0;
    for (const folder of rawFolders) {
      for (const file of readdirSync(join(CAPTURES_DIR, folder)).filter((entry) => entry.endsWith(".html"))) {
        const raw = decodeLatin9(new Uint8Array(readFileSync(join(CAPTURES_DIR, folder, file))));
        for (const { selector } of RFAF_ANONYMIZE_CONFIG.personSelectors) {
          for (const name of cells(raw, selector)) {
            if (name === "") continue;
            namesChecked += 1;
            if (haystack.includes(normalize(name))) leakedNames += 1;
            for (const token of normalize(name).split(/[^a-z0-9ñ]+/).filter((part) => part.length >= 4)) {
              if (new RegExp(`(?<![a-z0-9])${token}(?![a-z0-9])`).test(haystack)) leakedTokens += 1;
            }
          }
        }
      }
    }
    expect(namesChecked).toBeGreaterThan(0);
    expect(leakedNames).toBe(0);
    expect(leakedTokens).toBe(0);
  });

  test("the raw capture folder is not referenced from any fixture", () => {
    for (const file of FIXTURE_FILES) expect(textOf(file)).not.toContain("rfaf-captures");
  });
});
