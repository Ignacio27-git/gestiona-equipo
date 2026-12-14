// @vitest-environment node
import { describe, expect, test } from "vitest";

import { repoFileExists, readRepoFile } from "./helpers/repo";

const RECIPIENTS_PATH = "scripts/backup/recipients.txt";
const RECIPIENT = /^age1[02-9ac-hj-np-z]{58}$/;
// Built from parts so this file never contains the private-key marker literally.
const PRIVATE_MARKER = ["AGE", "SECRET", "KEY", ""].join("-");

/** Contract of the committed recipients file (BK-6): exactly two public age recipients, never a private key. */
function violations(raw: string): string[] {
  const found: string[] = [];
  const lines = raw.replace(/\r\n?/g, "\n").split("\n").map((line) => line.trim());
  if (raw.includes(PRIVATE_MARKER)) found.push("private key present");
  const entries = lines.filter((line) => line !== "" && !line.startsWith("#"));
  const recipients = entries.filter((line) => RECIPIENT.test(line));
  if (recipients.length !== entries.length) found.push("line that is not an age1 recipient");
  if (recipients.length !== 2) found.push(`expected exactly 2 recipients, found ${recipients.length}`);
  if (new Set(recipients).size !== recipients.length) found.push("duplicate recipient");
  return found;
}

const KEY_A = `age1${"q".repeat(58)}`;
const KEY_B = `age1${"p".repeat(58)}`;
const KEY_C = `age1${"z".repeat(58)}`;
const good = `# custodian: A\n${KEY_A}\n# custodian: B\n${KEY_B}\n`;

describe("backup recipients contract", () => {
  test("the committed recipients file exists and conforms", () => {
    expect(repoFileExists(RECIPIENTS_PATH), `${RECIPIENTS_PATH} must be created with the two custodians' public keys`).toBe(true);
    expect(violations(readRepoFile(RECIPIENTS_PATH))).toEqual([]);
  });
});

describe("backup recipients detector (non-vacuous)", () => {
  test("fixture baseline is conforming", () => {
    expect(violations(good)).toEqual([]);
  });

  test.each([
    ["one key", `${KEY_A}\n`, "expected exactly 2"],
    ["three keys", `${good}${KEY_C}\n`, "expected exactly 2"],
    ["private key line", `${good}${PRIVATE_MARKER}1QQQ\n`, "private key present"],
    ["malformed line", `${good}age1short\n`, "not an age1 recipient"],
    ["duplicate recipient", `${KEY_A}\n${KEY_A}\n`, "duplicate"],
    ["empty file", "", "expected exactly 2"],
  ])("fails on %s", (_name, mutated, expected) => {
    expect(violations(mutated).join("|")).toContain(expected);
  });
});
