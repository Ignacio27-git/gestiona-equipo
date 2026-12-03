// @vitest-environment node
import { describe, expect, test } from "vitest";

import { repoFileExists } from "./helpers/repo";
import {
  WORKFLOW_PATH,
  normalizeWorkflow,
  readWorkflow,
  runCommands,
  stepUsing,
  topLevelBlock,
  usesRefs,
} from "./helpers/workflow";

const EXPECTED_COMMANDS = [
  "pnpm install --frozen-lockfile",
  "pnpm lint",
  "pnpm typecheck",
  "pnpm test",
  "pnpm build",
];

/** Every R1-R8 property of the contract, as violations (empty = conforming). */
function violations(raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];
  const on = topLevelBlock(text, "on");
  const pullRequest = /^\s*pull_request:\s*(.*)$/m.exec(on);
  if (!pullRequest) found.push("R1 pull_request trigger missing");
  else if (/^\s+branches:/m.test(on.slice(on.indexOf("pull_request:"), on.indexOf("push:") === -1 ? undefined : on.indexOf("push:"))))
    found.push("R1 pull_request has a branch filter");
  if (/pull_request_target/.test(text)) found.push("R1 pull_request_target used");
  if (!/^\s+push:\s*\n\s+branches:\s*\[\s*main\s*\]\s*$/m.test(on) && !/^\s+push:\s*\n\s+branches:\s*\n\s+-\s+main\s*$/m.test(on))
    found.push("R1 push is not limited to main");
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("R2 contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("R2 write permission present");
  const concurrency = topLevelBlock(text, "concurrency");
  if (!/group:.*github\.workflow.*github\.ref/.test(concurrency)) found.push("R3 group lacks workflow and ref");
  if (!/cancel-in-progress:.*pull_request/.test(concurrency)) found.push("R3 cancel is not limited to pull_request");
  const setupNode = stepUsing(text, "actions/setup-node");
  if (!/node-version-file:\s*\.nvmrc\s*$/m.test(setupNode)) found.push("R4 node-version-file: .nvmrc missing");
  if (!/cache:\s*pnpm\s*$/m.test(setupNode)) found.push("R4 cache: pnpm missing");
  const pnpmSetup = stepUsing(text, "pnpm/action-setup");
  if (pnpmSetup === "") found.push("R4 pnpm/action-setup missing");
  if (/^\s*version:/m.test(pnpmSetup) || /^\s*version:/m.test(setupNode)) found.push("R4 explicit version input");
  const order = text.indexOf("pnpm/action-setup@");
  if (order === -1 || order > text.indexOf("actions/setup-node@")) found.push("R4 pnpm setup must precede setup-node");
  for (const ref of usesRefs(text)) if (!/@v\d+$/.test(ref)) found.push(`R4 not major-pinned: ${ref}`);
  if (JSON.stringify(runCommands(text)) !== JSON.stringify(EXPECTED_COMMANDS)) found.push("R5/R6 run commands differ");
  if (/test:e2e|playwright/i.test(text)) found.push("R7 e2e or playwright present");
  if (!/^\s+timeout-minutes:\s*15\s*$/m.test(text)) found.push("R8 timeout-minutes: 15 missing");
  if (/continue-on-error/.test(text)) found.push("R6 continue-on-error present");
  return found;
}

const CONFORMING = `# CI
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.event_name == 'pull_request' }}

jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build
`;

describe("ci workflow contract", () => {
  test("S9.1 .github/workflows/ci.yml exists", () => {
    expect(repoFileExists(WORKFLOW_PATH), `${WORKFLOW_PATH} must exist`).toBe(true);
  });

  test("S9.2 the real workflow has no violations of R1-R8", () => {
    expect(violations(readWorkflow())).toEqual([]);
  });

  test("S1.4 / S4 / S6 the real workflow keeps its key lines", () => {
    const text = readWorkflow();
    expect(runCommands(text)).toEqual(EXPECTED_COMMANDS);
    expect(usesRefs(text).every((ref) => /@v\d+$/.test(ref))).toBe(true);
  });
});

describe("ci workflow guard (fixtures)", () => {
  test("S9.2 a conforming fixture passes", () => {
    expect(violations(CONFORMING)).toEqual([]);
  });

  test("S9.3 adding pnpm test:e2e fails", () => {
    expect(violations(`${CONFORMING}      - run: pnpm test:e2e\n`)).not.toEqual([]);
  });

  test("S9.4 a version input under pnpm/action-setup fails", () => {
    const text = CONFORMING.replace("pnpm/action-setup@v6", "pnpm/action-setup@v6\n        with:\n          version: 11");
    expect(violations(text).join()).toMatch(/R4 explicit version/);
  });

  test("S9.5 reordered steps fail", () => {
    const text = CONFORMING.replace("      - run: pnpm test\n      - run: pnpm build\n", "      - run: pnpm build\n      - run: pnpm test\n");
    expect(violations(text).join()).toMatch(/R5\/R6/);
  });

  test("S9.6 removing --frozen-lockfile fails", () => {
    expect(violations(CONFORMING.replace(" --frozen-lockfile", "")).join()).toMatch(/R5\/R6/);
  });

  test("S9.6 contents: write fails", () => {
    expect(violations(CONFORMING.replace("contents: read", "contents: write")).join()).toMatch(/R2/);
  });

  test("S9.6 a branch filter on pull_request fails", () => {
    const text = CONFORMING.replace("  pull_request:\n", "  pull_request:\n    branches: [main]\n");
    expect(violations(text).join()).toMatch(/R1 pull_request has a branch filter/);
  });

  test("S9.6 a missing or altered timeout fails", () => {
    expect(violations(CONFORMING.replace("    timeout-minutes: 15\n", "")).join()).toMatch(/R8/);
    expect(violations(CONFORMING.replace("timeout-minutes: 15", "timeout-minutes: 30")).join()).toMatch(/R8/);
  });

  test("S1 pull_request_target and unrestricted push fail", () => {
    expect(violations(CONFORMING.replace("  pull_request:", "  pull_request_target:")).join()).toMatch(/R1/);
    expect(violations(CONFORMING.replace("branches: [main]", "branches: [main, dev]")).join()).toMatch(/R1 push/);
  });

  test("S3 cancelling push runs fails", () => {
    expect(violations(CONFORMING.replace(/cancel-in-progress:.*/, "cancel-in-progress: true")).join()).toMatch(/R3/);
  });

  test("S4.4 a branch-pinned action fails", () => {
    expect(violations(CONFORMING.replace("actions/checkout@v7", "actions/checkout@main")).join()).toMatch(/R4 not major-pinned/);
  });

  test("S4 setup-node before pnpm setup fails", () => {
    const text = CONFORMING.replace("      - uses: pnpm/action-setup@v6\n", "").replace("      - run: pnpm install", "      - uses: pnpm/action-setup@v6\n      - run: pnpm install");
    expect(violations(text).join()).toMatch(/R4 pnpm setup must precede/);
  });
});
