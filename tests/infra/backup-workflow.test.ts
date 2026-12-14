// @vitest-environment node
import { describe, expect, test } from "vitest";

import { repoFileExists, readRepoFile } from "./helpers/repo";
import {
  WORKFLOWS_DIR,
  jobBlock,
  jobNames,
  normalizeWorkflow,
  readWorkflow,
  runCommands,
  secretNames,
  stepRunning,
  stepUsing,
  topLevelBlock,
  usesRefs,
} from "./helpers/workflow";

const BACKUP_PATH = `${WORKFLOWS_DIR}/backup.yml`;
const CORE_PATH = "scripts/backup/backup-core.ts";
const RUN_PATH = "scripts/backup/run-backup.ts";
const INSTALL = "pnpm install --frozen-lockfile";
const APT = "sudo apt-get update && sudo apt-get install -y age";
const BACKUP = "pnpm exec tsx scripts/backup/main.ts";
const SECRETS = ["B2_APPLICATION_KEY", "B2_BUCKET", "B2_KEY_ID", "B2_REGION", "SUPABASE_BACKUP_DB_URL"];

/** Every property of the backup workflow contract (BK-1, 2, 6, 7, 9, 10), as violations (empty = conforming). */
function violations(raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];

  // BK-1 triggers: exactly one daily cron and manual dispatch.
  const on = topLevelBlock(text, "on");
  const triggers = [...on.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]);
  if (JSON.stringify(triggers) !== JSON.stringify(["schedule", "workflow_dispatch"])) found.push("BK-1 triggers are not exactly schedule and workflow_dispatch");
  if ([...on.matchAll(/^\s+-\s+cron:/gm)].length !== 1) found.push("BK-1 not exactly one cron");

  // BK-1 permissions, serialization, job shape.
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("BK-1 contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("BK-1 write permission present");
  const concurrency = topLevelBlock(text, "concurrency");
  if (!/^\s+group:\s*backup\s*$/m.test(concurrency)) found.push("BK-1 concurrency group backup missing");
  if (!/cancel-in-progress:\s*false\s*$/m.test(concurrency)) found.push("BK-1 cancel-in-progress is not false");
  if (JSON.stringify(jobNames(text)) !== JSON.stringify(["backup"])) found.push("BK-1 jobs are not exactly backup");
  const job = jobBlock(text, "backup");
  if (job === "") return [...found, "BK-1 backup job missing"];
  if (!/^\s+environment:\s*production\s*$/m.test(job)) found.push("BK-1 environment: production missing");
  if (!/^\s+timeout-minutes:\s*\d+\s*$/m.test(job)) found.push("BK-1 timeout-minutes missing");
  if (/^\s+needs:/m.test(job)) found.push("BK-1 job has needs");
  if (!/node-version-file:\s*\.nvmrc\s*$/m.test(stepUsing(job, "actions/setup-node"))) found.push("BK-1 node-version-file: .nvmrc missing");

  // BK-2 commands: exact single-line runs, in order, no expressions.
  if (JSON.stringify(runCommands(job)) !== JSON.stringify([INSTALL, APT, BACKUP])) found.push("BK-2 run commands differ");
  if (runCommands(text).some((cmd) => cmd.includes("${{"))) found.push("BK-2 expression inside run");
  if (/^\s*(?:-\s+)?run:\s*[|>]/m.test(text)) found.push("BK-2 block-scalar run");
  const order = [job.indexOf("actions/checkout@"), job.indexOf("pnpm/action-setup@"), job.indexOf("actions/setup-node@"), job.indexOf(INSTALL), job.indexOf(APT), job.indexOf(BACKUP)];
  if (order.some((i) => i === -1) || order.some((value, i) => i > 0 && value < (order[i - 1] as number))) {
    found.push("BK-2 step order checkout, pnpm, node, install, apt, backup violated");
  }
  if (usesRefs(text).some((ref) => !/@v\d+$/.test(ref))) found.push("BK-2 action not pinned to a major tag");
  if (/NEXT_PUBLIC_/.test(text)) found.push("BK-2 NEXT_PUBLIC_ variable present");

  // BK-2 secrets: exactly the five, only on the backup step, never workflow- or job-wide, never echoed.
  if (JSON.stringify(secretNames(text)) !== JSON.stringify(SECRETS)) found.push("BK-2 secret set differs");
  const backup = stepRunning(job, BACKUP);
  if (backup === "") return [...found, "BK-2 backup step missing"];
  if (JSON.stringify(secretNames(backup)) !== JSON.stringify(SECRETS)) found.push("BK-2 secrets not all provided by the backup step");
  if (secretNames(text.replace(backup, "")).length > 0) found.push("BK-2 secret outside the backup step");
  if (/echo\b[^\n]*(SUPABASE_|B2_|secrets\.)/.test(text)) found.push("BK-2 secret echoed");

  // skip_keepalive: boolean input, default false, reaches the script only through the step env.
  const input = /^ {6}skip_keepalive:\s*\n((?: {8,}\S.*\n?)*)/m.exec(on)?.[1] ?? "";
  if (input === "") found.push("SKIP dispatch input skip_keepalive missing");
  if (input !== "" && !/^\s+type:\s*boolean\s*$/m.test(input)) found.push("SKIP input is not type boolean");
  if (input !== "" && !/^\s+default:\s*false\s*$/m.test(input)) found.push("SKIP input default is not false");
  if (!/^\s+SKIP_KEEPALIVE:\s*\$\{\{\s*inputs\.skip_keepalive\s*\}\}\s*$/m.test(backup)) found.push("SKIP step env SKIP_KEEPALIVE missing");
  if (/\binputs\./.test(text.replace(backup, ""))) found.push("SKIP input referenced outside the backup step env");
  if (runCommands(text).some((cmd) => /inputs\.|skip_keepalive/i.test(cmd))) found.push("SKIP input used inside run");

  // BK-6 no artifacts or caches of dumps; BK-9 never deletes; BK-10 failures are never swallowed.
  if (/actions\/(?:upload-artifact|cache)@/.test(text)) found.push("BK-6 upload-artifact or cache used");
  if (/\bs3 rm\b|delete-object|\bs3 sync\b/.test(text)) found.push("BK-9 object deletion present");
  if (/continue-on-error/.test(text)) found.push("BK-10 continue-on-error present");
  if (/\|\|\s*true\b/.test(text)) found.push("BK-10 || true present");
  return found;
}

/** Properties of the backup scripts (BK-6, 7, 9, 10) as violations. `src` is the concatenated non-test source. */
function scriptViolations(src: string): string[] {
  const found: string[] = [];
  if (!/s3\.\$\{[^}]*\}\.backblazeb2\.com/.test(src) || !/\^eu-central-\\d\{3\}\$/.test(src)) found.push("BK-7 eu b2 endpoint guard missing");
  if (/r2\.cloudflarestorage\.com|cloudflare/i.test(src)) found.push("BK-7 r2 endpoint present");
  if (/s3\.(?!\$\{)[a-z]{2}-[a-z]+-\d+\.backblazeb2\.com/.test(src)) found.push("BK-7 hard-coded non-eu b2 host present");
  if (/\bs3 rm\b|"rm"|delete-object|--delete\b/.test(src.replace(/deps\.rm|rm:|rmSync/g, ""))) found.push("BK-9 object deletion present");
  if (/shell:\s*true/.test(src)) found.push("BK-2 shell: true present");
  if (/\bupload-artifact\b/.test(src)) found.push("BK-6 upload-artifact referenced");
  if (!/"s3",\s*"cp"/.test(src)) found.push("BK-7 aws s3 cp missing");
  if (!/-R/.test(src) || !/recipients\.txt/.test(src)) found.push("BK-6 age -R recipients missing");
  return found;
}

describe("backup.yml contract", () => {
  test("file exists and conforms", () => {
    expect(repoFileExists(BACKUP_PATH)).toBe(true);
    expect(violations(readWorkflow(BACKUP_PATH))).toEqual([]);
  });
});

describe("backup scripts contract", () => {
  test("sources conform", () => {
    expect(scriptViolations(`${readRepoFile(CORE_PATH)}\n${readRepoFile(RUN_PATH)}`)).toEqual([]);
  });

  test.each([
    ["region guard widened to any region", (t: string) => t.replace("^eu-central-\\d{3}$", "^[a-z]+-[a-z]+-\\d{3}$"), "BK-7"],
    ["r2 endpoint reintroduced", (t: string) => `${t}\nconst x = "https://a.eu.r2.cloudflarestorage.com";`, "BK-7"],
    ["hard-coded non-eu b2 host", (t: string) => `${t}\nconst x = "https://s3.us-west-004.backblazeb2.com";`, "BK-7"],
    ["endpoint without the region", (t: string) => t.replace(/s3\.\$\{[^}]*\}\.backblazeb2\.com/, "s3.backblazeb2.com"), "BK-7"],
    ["object deletion", (t: string) => `${t}\n"s3", "rm"`, "BK-9"],
    ["shell true", (t: string) => `${t}\nshell: true`, "BK-2"],
  ])("fails when %s", (_name, mutate, rule) => {
    const base = `${readRepoFile(CORE_PATH)}\n${readRepoFile(RUN_PATH)}`;
    const mutated = mutate(base);
    expect(mutated).not.toBe(base);
    expect(scriptViolations(mutated).some((v) => v.startsWith(rule))).toBe(true);
  });
});

describe("backup.yml detector (non-vacuous)", () => {
  const base = () => (repoFileExists(BACKUP_PATH) ? readWorkflow(BACKUP_PATH) : "");
  const cases: Array<[string, (t: string) => string, string]> = [
    ["push trigger added", (t) => t.replace("workflow_dispatch:", "push:\n    branches: [main]\n  workflow_dispatch:"), "BK-1"],
    ["pull_request trigger added", (t) => t.replace("workflow_dispatch:", "pull_request:\n  workflow_dispatch:"), "BK-1"],
    ["second cron", (t) => t.replace(/(\n\s+- cron: .*)/, "$1$1"), "BK-1"],
    ["environment removed", (t) => t.replace(/^\s+environment: production\n/m, ""), "BK-1"],
    ["timeout removed", (t) => t.replace(/^\s+timeout-minutes: \d+\n/m, ""), "BK-1"],
    ["cancel-in-progress true", (t) => t.replace("cancel-in-progress: false", "cancel-in-progress: true"), "BK-1"],
    ["write permission", (t) => t.replace("contents: read", "contents: write"), "BK-1"],
    ["job-wide secret env", (t) => t.replace("    steps:", "    env:\n      LEAK: ${{ secrets.B2_BUCKET }}\n    steps:"), "BK-2"],
    ["extra secret", (t) => `${t}\n          X: \${{ secrets.OTHER }}`, "BK-2"],
    ["secret in a run line", (t) => t.replace(INSTALL, `${INSTALL} \${{ secrets.B2_BUCKET }}`), "BK-2"],
    ["expression in run", (t) => t.replace(INSTALL, `${INSTALL} \${{ github.ref }}`), "BK-2"],
    ["extra run command", (t) => `${t}\n      - run: echo hi`, "BK-2"],
    ["secret echoed", (t) => `${t}\n      - run: echo $B2_BUCKET`, "BK-2"],
    ["unpinned action", (t) => t.replace("actions/checkout@v7", "actions/checkout@main"), "BK-2"],
    ["NEXT_PUBLIC_ variable", (t) => `${t}\n          NEXT_PUBLIC_A: "1"`, "BK-2"],
    ["backup step before install", (t) => t.replace(INSTALL, "X").replace(BACKUP, INSTALL).replace("X", BACKUP), "BK-2"],
    ["upload-artifact", (t) => `${t}\n      - uses: actions/upload-artifact@v4`, "BK-6"],
    ["cache action", (t) => `${t}\n      - uses: actions/cache@v4`, "BK-6"],
    ["s3 rm", (t) => `${t}\n      - run: aws s3 rm s3://b/x`, "BK-9"],
    ["delete-object", (t) => `${t}\n      - run: aws s3api delete-object`, "BK-9"],
    ["continue-on-error", (t) => t.replace("    steps:", "    continue-on-error: true\n    steps:"), "BK-10"],
    ["|| true", (t) => t.replace(BACKUP, `${BACKUP} || true`), "BK-10"],
    ["skip_keepalive input type string", (t) => t.replace("type: boolean", "type: string"), "SKIP"],
    ["skip_keepalive default true", (t) => t.replace("default: false", "default: true"), "SKIP"],
    ["skip_keepalive input removed", (t) => t.replace(/^ {6}skip_keepalive:[\s\S]*?(?=\npermissions:)/m, "      other:\n        type: boolean\n        default: false\n"), "SKIP"],
    ["skip_keepalive used in run", (t) => t.replace(BACKUP, `${BACKUP} \${{ inputs.skip_keepalive }}`), "SKIP"],
    ["skip_keepalive passed job-wide", (t) => t.replace("    steps:", "    env:\n      SKIP_KEEPALIVE: ${{ inputs.skip_keepalive }}\n    steps:"), "SKIP"],
    ["SKIP_KEEPALIVE env missing", (t) => t.replace(/^\s+SKIP_KEEPALIVE: .*\n/m, ""), "SKIP"],
  ];
  test.each(cases)("fails when %s", (_name, mutate, rule) => {
    const mutated = mutate(base());
    expect(mutated).not.toBe(base());
    expect(violations(mutated).some((v) => v.startsWith(rule))).toBe(true);
  });
});
