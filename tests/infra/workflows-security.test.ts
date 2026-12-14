// @vitest-environment node
import { describe, expect, test } from "vitest";

import {
  WORKFLOWS_DIR,
  listWorkflows,
  normalizeWorkflow,
  readWorkflow,
  runCommands,
  topLevelBlock,
  usesRefs,
} from "./helpers/workflow";

const SECRETS_ALLOWED_IN = [`${WORKFLOWS_DIR}/migrations.yml`, `${WORKFLOWS_DIR}/backup.yml`];

/** Invariants every workflow must keep, present and future (violations; empty = conforming). */
function violations(path: string, raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("top-level contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("write permission present");
  if (/pull_request_target/.test(text)) found.push("pull_request_target used");
  if (usesRefs(text).some((ref) => !/@v\d+$/.test(ref))) found.push("action not pinned to a major tag");
  if (runCommands(text).some((cmd) => cmd.includes("${{"))) found.push("expression inside run");
  if (/^\s*(?:-\s+)?run:\s*[|>]/m.test(text)) found.push("block-scalar run");
  if (/NEXT_PUBLIC_/.test(text)) found.push("NEXT_PUBLIC_ variable present");
  if (!SECRETS_ALLOWED_IN.includes(path) && /\bsecrets\./.test(text)) found.push("secrets outside the allow-listed workflows");
  return found;
}

describe("cross-workflow security invariants", () => {
  test("A10 every workflow conforms", () => {
    const files = listWorkflows();
    expect(files).toEqual(
      expect.arrayContaining([`${WORKFLOWS_DIR}/ci.yml`, `${WORKFLOWS_DIR}/smoke.yml`, `${WORKFLOWS_DIR}/migrations.yml`]),
    );
    for (const file of files) {
      expect(violations(file, readWorkflow(file)), file).toEqual([]);
    }
  });

  const good = "permissions:\n  contents: read\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n      - run: pnpm test\n";
  test("fixture baseline is conforming", () => {
    expect(violations(`${WORKFLOWS_DIR}/x.yml`, good)).toEqual([]);
  });

  test.each([
    ["no top-level read permission", good.replace("contents: read", "issues: read"), "contents: read missing"],
    ["write permission", good.replace("contents: read", "contents: write"), "write permission"],
    ["pull_request_target", `on:\n  pull_request_target:\n${good}`, "pull_request_target"],
    ["unpinned action", good.replace("@v7", "@main"), "not pinned"],
    ["SHA-pinned instead of major tag", good.replace("@v7", "@0123456789abcdef"), "not pinned"],
    ["expression in run", good.replace("pnpm test", "echo ${{ github.ref }}"), "expression inside run"],
    ["block-scalar run", good.replace("- run: pnpm test", "- run: |\n          pnpm test"), "block-scalar"],
    ["NEXT_PUBLIC_ variable", `${good}# x\n    env:\n      NEXT_PUBLIC_A: "1"\n`, "NEXT_PUBLIC_"],
    ["secret outside migrations", `${good}    env:\n      A: \${{ secrets.A }}\n`, "secrets outside"],
  ])("fails on %s", (_name, mutated, expected) => {
    expect(violations(`${WORKFLOWS_DIR}/x.yml`, mutated).join("|")).toContain(expected);
  });

  const withSecret = `${good}    env:\n      A: \${{ secrets.A }}\n`;
  test.each(SECRETS_ALLOWED_IN)("secrets are accepted in %s", (file) => {
    expect(violations(file, withSecret)).toEqual([]);
  });

  test.each([`${WORKFLOWS_DIR}/ci.yml`, `${WORKFLOWS_DIR}/smoke.yml`])("secrets are rejected in %s", (file) => {
    expect(violations(file, withSecret).join("|")).toContain("secrets outside");
  });
});
