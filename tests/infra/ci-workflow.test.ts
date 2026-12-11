// @vitest-environment node
import { describe, expect, test } from "vitest";

import { repoFileExists } from "./helpers/repo";
import {
  WORKFLOW_PATH,
  jobBlock,
  jobNames,
  normalizeWorkflow,
  readWorkflow,
  runCommands,
  stepUsing,
  topLevelBlock,
  usesRefs,
} from "./helpers/workflow";

const CHECKS_COMMANDS = [
  "pnpm install --frozen-lockfile",
  "pnpm lint",
  "pnpm typecheck",
  "pnpm test",
  "pnpm build",
];

const ENV_EXPORT = 'pnpm exec tsx scripts/local-supabase-env.ts >> "$GITHUB_ENV"';

const E2E_COMMANDS = [
  "pnpm install --frozen-lockfile",
  "pnpm exec playwright install --with-deps chromium",
  "pnpm db:start",
  ENV_EXPORT,
  "pnpm test:e2e",
];

// The integration suite runs adapters against the same local stack: it reads the stack's status itself.
const DB_COMMANDS = ["pnpm install --frozen-lockfile", "pnpm db:start", "pnpm test:db", "pnpm test:integration"];

/** Index of `needle` in `text`, or -1; used to compare the order of steps. */
function before(text: string, first: string, second: string): boolean {
  const a = text.indexOf(first);
  const b = text.indexOf(second);
  return a !== -1 && b !== -1 && a < b;
}

/** Properties shared by both jobs: toolchain setup order and the env flag. */
function jobSetupViolations(name: string, job: string): string[] {
  const found: string[] = [];
  if (job === "") return [`${name} job missing`];
  if (/^\s+needs:/m.test(job)) found.push(`${name} has needs`);
  const setupNode = stepUsing(job, "actions/setup-node");
  const pnpmSetup = stepUsing(job, "pnpm/action-setup");
  if (pnpmSetup === "") found.push(`${name} pnpm/action-setup missing`);
  if (/^\s*version:/m.test(pnpmSetup) || /^\s*version:/m.test(setupNode)) found.push(`${name} explicit version input`);
  if (!/node-version-file:\s*\.nvmrc\s*$/m.test(setupNode)) found.push(`${name} node-version-file: .nvmrc missing`);
  if (!/cache:\s*pnpm\s*$/m.test(setupNode)) found.push(`${name} cache: pnpm missing`);
  if (!before(job, "pnpm/action-setup@", "actions/setup-node@")) found.push(`${name} pnpm setup must precede setup-node`);
  if (!before(job, "actions/setup-node@", "pnpm install --frozen-lockfile")) found.push(`${name} install must follow setup-node`);
  if (!/^\s+NEXT_TELEMETRY_DISABLED:\s*"1"\s*$/m.test(job)) found.push(`${name} NEXT_TELEMETRY_DISABLED missing`);
  return found;
}

/** Every property of the CI standard contract, as violations (empty = conforming). */
function violations(raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];

  // Triggers.
  const on = topLevelBlock(text, "on");
  if (/pull_request_target/.test(text)) found.push("R1 pull_request_target used");
  if (!/^\s+pull_request:\s*\n\s+branches:\s*\[\s*main\s*\]\s*$/m.test(on)) found.push("R1 pull_request is not limited to main");
  if (!/^\s+push:\s*\n\s+branches:\s*\[\s*main\s*\]\s*$/m.test(on)) found.push("R1 push is not limited to main");
  if (!/^\s+workflow_dispatch:/m.test(on)) found.push("R1 workflow_dispatch missing");

  // Permissions and concurrency.
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("R2 contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("R2 write permission present");
  const concurrency = topLevelBlock(text, "concurrency");
  if (!/group:.*github\.workflow.*github\.ref/.test(concurrency)) found.push("R3 group lacks workflow and ref");
  if (!/cancel-in-progress:\s*true\s*$/m.test(concurrency)) found.push("R3 cancel-in-progress is not true");

  // Jobs.
  if (JSON.stringify(jobNames(text)) !== JSON.stringify(["checks", "e2e", "db"])) found.push("R4 jobs are not exactly checks, e2e and db");
  const checks = jobBlock(text, "checks");
  const e2e = jobBlock(text, "e2e");
  const db = jobBlock(text, "db");
  found.push(...jobSetupViolations("checks", checks), ...jobSetupViolations("e2e", e2e), ...jobSetupViolations("db", db));
  if (checks !== "" && !/^\s+timeout-minutes:\s*15\s*$/m.test(checks)) found.push("R8 checks timeout-minutes: 15 missing");
  if (e2e !== "" && !/^\s+timeout-minutes:\s*25\s*$/m.test(e2e)) found.push("R8 e2e timeout-minutes: 25 missing");
  if (db !== "" && !/^\s+timeout-minutes:\s*15\s*$/m.test(db)) found.push("R8 db timeout-minutes: 15 missing");

  // checks: commands and order, no e2e.
  if (JSON.stringify(runCommands(checks)) !== JSON.stringify(CHECKS_COMMANDS)) found.push("R5 checks run commands differ");
  if (/test:e2e|playwright/i.test(checks)) found.push("R7 e2e or playwright inside checks");

  // e2e: browser install, cache, run, failure artifact.
  if (JSON.stringify(runCommands(e2e)) !== JSON.stringify(E2E_COMMANDS)) found.push("R6 e2e run commands differ");
  const cache = stepUsing(e2e, "actions/cache");
  if (!/path:\s*~\/\.cache\/ms-playwright\s*$/m.test(cache)) found.push("R6 playwright cache path missing");
  if (!/key:.*runner\.os.*hashFiles\('pnpm-lock\.yaml'\)/.test(cache)) found.push("R6 playwright cache not keyed on pnpm-lock.yaml");
  const upload = stepUsing(e2e, "actions/upload-artifact");
  if (!/^\s+if:\s*failure\(\)\s*$/m.test(upload)) found.push("R6 artifact upload is not limited to failure()");
  if (!/path:\s*test-results\/?\s*$/m.test(upload)) found.push("R6 artifact path test-results missing");
  if (!before(e2e, "playwright install", "pnpm test:e2e")) found.push("R6 browser install must precede test:e2e");
  if (!before(e2e, "pnpm db:start", ENV_EXPORT) || !before(e2e, ENV_EXPORT, "pnpm test:e2e")) found.push("R6 e2e must start Supabase and export its env before test:e2e");

  // db: pgTAP against the local stack, no e2e tooling.
  if (JSON.stringify(runCommands(db)) !== JSON.stringify(DB_COMMANDS)) found.push("R9 db run commands differ");
  if (/playwright|test:e2e/i.test(db)) found.push("R9 e2e or playwright inside db");
  if (!before(e2e, "pnpm test:e2e", "actions/upload-artifact@")) found.push("R6 artifact upload must follow test:e2e");

  // Whole file.
  for (const ref of usesRefs(text)) if (!/@v\d+$/.test(ref)) found.push(`R4 not major-pinned: ${ref}`);
  if (/^\s*node-version:/m.test(text)) found.push("R4 node-version literal present");
  if (/secrets\./.test(text)) found.push("R2 secrets used");
  if (/continue-on-error/.test(text)) found.push("R6 continue-on-error present");
  return found;
}

const CONFORMING = `# CI
name: CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  checks:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      NEXT_TELEMETRY_DISABLED: "1"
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

  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    env:
      NEXT_TELEMETRY_DISABLED: "1"
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - uses: actions/cache@v6
        with:
          path: ~/.cache/ms-playwright
          key: \${{ runner.os }}-playwright-\${{ hashFiles('pnpm-lock.yaml') }}
      - run: pnpm exec playwright install --with-deps chromium
      - run: pnpm db:start
      - run: pnpm exec tsx scripts/local-supabase-env.ts >> "$GITHUB_ENV"
      - run: pnpm test:e2e
      - uses: actions/upload-artifact@v7
        if: failure()
        with:
          name: playwright-test-results
          path: test-results/
          retention-days: 7

  db:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      NEXT_TELEMETRY_DISABLED: "1"
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm db:start
      - run: pnpm test:db
      - run: pnpm test:integration
`;

describe("ci workflow contract", () => {
  test("S9.1 .github/workflows/ci.yml exists", () => {
    expect(repoFileExists(WORKFLOW_PATH), `${WORKFLOW_PATH} must exist`).toBe(true);
  });

  test("S9.2 the real workflow has no violations of the contract", () => {
    expect(violations(readWorkflow())).toEqual([]);
  });

  test("S1.4 / S4 / S6 the real workflow keeps its key lines", () => {
    const text = readWorkflow();
    expect(jobNames(text)).toEqual(["checks", "e2e", "db"]);
    expect(runCommands(jobBlock(text, "checks"))).toEqual(CHECKS_COMMANDS);
    expect(runCommands(jobBlock(text, "e2e"))).toEqual(E2E_COMMANDS);
    expect(runCommands(jobBlock(text, "db"))).toEqual(DB_COMMANDS);
    expect(usesRefs(text).every((ref) => /@v\d+$/.test(ref))).toBe(true);
  });
});

describe("ci workflow guard (fixtures)", () => {
  test("S9.2 a conforming fixture passes", () => {
    expect(violations(CONFORMING)).toEqual([]);
  });

  test("S9.3 test:e2e inside checks fails", () => {
    const text = CONFORMING.replace("      - run: pnpm build\n", "      - run: pnpm build\n      - run: pnpm test:e2e\n");
    expect(violations(text).join()).toMatch(/R5 checks|R7/);
  });

  test("S9.4 a version input under pnpm/action-setup fails", () => {
    const text = CONFORMING.replace("pnpm/action-setup@v6", "pnpm/action-setup@v6\n        with:\n          version: 11");
    expect(violations(text).join()).toMatch(/explicit version/);
  });

  test("S9.5 reordered checks steps fail", () => {
    const text = CONFORMING.replace("      - run: pnpm test\n      - run: pnpm build\n", "      - run: pnpm build\n      - run: pnpm test\n");
    expect(violations(text).join()).toMatch(/R5/);
  });

  test("S9.6 removing --frozen-lockfile fails", () => {
    expect(violations(CONFORMING.replace(/ --frozen-lockfile/g, "")).join()).toMatch(/R5|install must follow/);
  });

  test("S9.6 contents: write fails", () => {
    expect(violations(CONFORMING.replace("contents: read", "contents: write")).join()).toMatch(/R2/);
  });

  test("S9.6 a pull_request without the main filter fails", () => {
    expect(violations(CONFORMING.replace("  pull_request:\n    branches: [main]\n", "  pull_request:\n")).join()).toMatch(/R1 pull_request is not limited/);
  });

  test("S9.6 a missing or altered timeout fails in each job", () => {
    expect(violations(CONFORMING.replace("    timeout-minutes: 15\n", "")).join()).toMatch(/R8 checks/);
    expect(violations(CONFORMING.replace("timeout-minutes: 15", "timeout-minutes: 30")).join()).toMatch(/R8 checks/);
    expect(violations(CONFORMING.replace("timeout-minutes: 25", "timeout-minutes: 30")).join()).toMatch(/R8 e2e/);
    expect(violations(CONFORMING.replace("    timeout-minutes: 15\n    env:\n      NEXT_TELEMETRY_DISABLED: \"1\"\n    steps:\n      - uses: actions/checkout@v7\n      - uses: pnpm/action-setup@v6\n      - uses: actions/setup-node@v7\n        with:\n          node-version-file: .nvmrc\n          cache: pnpm\n      - run: pnpm install --frozen-lockfile\n      - run: pnpm db:start", "    timeout-minutes: 40\n    env:\n      NEXT_TELEMETRY_DISABLED: \"1\"\n    steps:\n      - uses: actions/checkout@v7\n      - uses: pnpm/action-setup@v6\n      - uses: actions/setup-node@v7\n        with:\n          node-version-file: .nvmrc\n          cache: pnpm\n      - run: pnpm install --frozen-lockfile\n      - run: pnpm db:start")).join()).toMatch(/R8 db/);
  });

  test("S1 pull_request_target, unrestricted push and missing workflow_dispatch fail", () => {
    expect(violations(CONFORMING.replace("  pull_request:", "  pull_request_target:")).join()).toMatch(/R1/);
    expect(violations(CONFORMING.replace("    branches: [main]\n  workflow_dispatch", "    branches: [main, dev]\n  workflow_dispatch")).join()).toMatch(/R1 push/);
    expect(violations(CONFORMING.replace("  workflow_dispatch:\n", "")).join()).toMatch(/R1 workflow_dispatch/);
  });

  test("S3 not cancelling in-progress runs fails", () => {
    expect(violations(CONFORMING.replace(/cancel-in-progress:.*/, "cancel-in-progress: false")).join()).toMatch(/R3/);
  });

  test("S4.4 a branch-pinned action fails", () => {
    expect(violations(CONFORMING.replace("actions/checkout@v7", "actions/checkout@main")).join()).toMatch(/R4 not major-pinned/);
  });

  test("S4 setup-node before pnpm setup fails", () => {
    const text = CONFORMING.replace("      - uses: pnpm/action-setup@v6\n", "").replace("      - run: pnpm install", "      - uses: pnpm/action-setup@v6\n      - run: pnpm install");
    expect(violations(text).join()).toMatch(/pnpm setup must precede/);
  });

  test("S4 a node-version literal or a secret fails", () => {
    expect(violations(CONFORMING.replace("node-version-file: .nvmrc", "node-version: 22")).join()).toMatch(/node-version/);
    expect(violations(CONFORMING.replace("      - run: pnpm lint", "      - run: pnpm lint\n        env:\n          K: ${{ secrets.K }}")).join()).toMatch(/secrets/);
  });

  test("S6 the job layout is enforced", () => {
    expect(violations(CONFORMING.replace("  e2e:\n", "  e2e:\n    needs: checks\n")).join()).toMatch(/e2e has needs/);
    expect(violations(CONFORMING.replace("  checks:", "  verify:")).join()).toMatch(/R4 jobs are not exactly/);
    expect(violations(CONFORMING.replace("  db:\n", "  db:\n    needs: checks\n")).join()).toMatch(/db has needs/);
  });

  test("S6 the e2e job needs the browser cache, install order and failure artifact", () => {
    expect(violations(CONFORMING.replace("hashFiles('pnpm-lock.yaml')", "github.sha")).join()).toMatch(/not keyed on pnpm-lock/);
    expect(violations(CONFORMING.replace("      - run: pnpm exec playwright install --with-deps chromium\n", "")).join()).toMatch(/R6 e2e run commands/);
    expect(violations(CONFORMING.replace("        if: failure()\n", "")).join()).toMatch(/limited to failure/);
    expect(violations(CONFORMING.replace("path: test-results/", "path: out/")).join()).toMatch(/test-results/);
  });

  test("S2 the telemetry flag is required in every job", () => {
    const once = CONFORMING.replace('    env:\n      NEXT_TELEMETRY_DISABLED: "1"\n', "");
    expect(violations(once).join()).toMatch(/NEXT_TELEMETRY_DISABLED missing/);
  });

  test("D-26 the db job runs pgTAP and the e2e job exports the local Supabase env", () => {
    expect(violations(CONFORMING.replace("      - run: pnpm test:db\n", "")).join()).toMatch(/R9 db run commands/);
    expect(violations(CONFORMING.replace("      - run: pnpm test:db\n", "      - run: pnpm test:db\n      - run: pnpm test:e2e\n")).join()).toMatch(/R9/);
    expect(violations(CONFORMING.replace("      - run: pnpm db:start\n      - run: pnpm exec tsx", "      - run: pnpm exec tsx")).join()).toMatch(/R6 e2e run commands/);
    expect(violations(CONFORMING.replace('      - run: pnpm exec tsx scripts/local-supabase-env.ts >> "$GITHUB_ENV"\n', "")).join()).toMatch(/R6 e2e run commands/);
  });
});
