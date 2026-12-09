// @vitest-environment node
import { describe, expect, test } from "vitest";

import { repoFileExists } from "./helpers/repo";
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
} from "./helpers/workflow";

const MIGRATIONS_PATH = `${WORKFLOWS_DIR}/migrations.yml`;
const INSTALL = "pnpm install --frozen-lockfile";
const LINK = 'pnpm exec supabase link --project-ref "$SUPABASE_PROJECT_ID" --yes';
const PUSH = 'pnpm exec supabase db push --remote --password "$SUPABASE_DB_PASSWORD" --yes';
const SECRETS = ["SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_PASSWORD", "SUPABASE_PROJECT_ID"];

function indexOfLine(text: string, needle: string): number {
  return text.indexOf(needle);
}

/** Every property of the migrations workflow contract, as violations (empty = conforming). */
function violations(raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];

  // MIG-1 triggers.
  const on = topLevelBlock(text, "on");
  if (!/^\s+push:\s*\n\s+branches:\s*\[\s*main\s*\]\s*\n\s+paths:/m.test(on)) found.push("MIG-1 push is not limited to main with paths");
  if (!/^\s+-\s+supabase\/migrations\/\*\*\s*$/m.test(on)) found.push("MIG-1 path supabase/migrations/** missing");
  if (!/^\s+-\s+\.github\/workflows\/migrations\.yml\s*$/m.test(on)) found.push("MIG-1 path migrations.yml missing");
  if (!/^\s+workflow_dispatch:/m.test(on)) found.push("MIG-1 workflow_dispatch missing");
  if (/^\s+(pull_request|pull_request_target):/m.test(on)) found.push("MIG-1 pull_request trigger present");

  // MIG-4 permissions and serialization.
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("MIG-4 contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("MIG-4 write permission present");
  const concurrency = topLevelBlock(text, "concurrency");
  if (!/^\s+group:\s*migrations\s*$/m.test(concurrency)) found.push("MIG-4 concurrency group migrations missing");
  if (!/cancel-in-progress:\s*false\s*$/m.test(concurrency)) found.push("MIG-4 cancel-in-progress is not false");

  // Job shape and MIG-3 environment.
  if (JSON.stringify(jobNames(text)) !== JSON.stringify(["migrate"])) found.push("MIG-2 jobs are not exactly migrate");
  const job = jobBlock(text, "migrate");
  if (job === "") return [...found, "MIG-2 migrate job missing"];
  if (!/^\s+environment:\s*production\s*$/m.test(job)) found.push("MIG-3 environment: production missing");
  if (!/^\s+timeout-minutes:\s*10\s*$/m.test(job)) found.push("MIG-2 timeout-minutes: 10 missing");
  if (/^\s+needs:/m.test(job)) found.push("MIG-2 job has needs");

  // MIG-2 step order and commands.
  if (JSON.stringify(runCommands(job)) !== JSON.stringify([INSTALL, LINK, PUSH])) found.push("MIG-2 run commands differ");
  const order = [
    indexOfLine(job, "actions/checkout@"),
    indexOfLine(job, "pnpm/action-setup@"),
    indexOfLine(job, "actions/setup-node@"),
    indexOfLine(job, INSTALL),
    indexOfLine(job, "supabase link"),
    indexOfLine(job, "supabase db push"),
  ];
  if (order.some((i) => i === -1) || order.some((value, i) => i > 0 && value < (order[i - 1] as number))) {
    found.push("MIG-2 step order checkout, pnpm, node, install, link, push violated");
  }
  if (/db reset/.test(text)) found.push("MIG-6 db reset present");
  if (!/node-version-file:\s*\.nvmrc\s*$/m.test(stepUsing(job, "actions/setup-node"))) found.push("MIG-2 node-version-file: .nvmrc missing");

  // MIG-3 / A7 secrets: exactly the three, only on link/push steps, never workflow- or job-wide.
  if (JSON.stringify(secretNames(text)) !== JSON.stringify(SECRETS)) found.push("MIG-3 secret set differs");
  if (/SUPABASE_SECRET_KEY|SUPABASE_PUBLISHABLE_KEY|NEXT_PUBLIC_/.test(text)) found.push("MIG-3 forbidden variable name present");
  const link = stepRunning(job, "pnpm exec supabase link");
  const push = stepRunning(job, "pnpm exec supabase db push");
  const scoped = link + "\n" + push;
  const scopedNames = secretNames(scoped);
  if (JSON.stringify(scopedNames) !== JSON.stringify(SECRETS)) found.push("MIG-3 secrets not provided by link and push steps");
  const outsideSteps = text.replace(link, "").replace(push, "");
  if (secretNames(outsideSteps).length > 0) found.push("A7 secret outside the link/push steps");
  if (/echo\b[^\n]*(SUPABASE_|secrets\.)/.test(text)) found.push("MIG-3 secret echoed");

  // Injection.
  if (runCommands(text).some((cmd) => cmd.includes("${{"))) found.push("INJ expression inside run");
  return found;
}

describe("migrations.yml contract", () => {
  test("file exists and conforms", () => {
    expect(repoFileExists(MIGRATIONS_PATH)).toBe(true);
    expect(violations(readWorkflow(MIGRATIONS_PATH))).toEqual([]);
  });
});

describe("migrations.yml detector (non-vacuous)", () => {
  const base = () => (repoFileExists(MIGRATIONS_PATH) ? readWorkflow(MIGRATIONS_PATH) : "");
  const cases: Array<[string, (t: string) => string, string]> = [
    ["environment removed", (t) => t.replace(/^\s+environment: production\n/m, ""), "MIG-3"],
    ["PR trigger added", (t) => t.replace("workflow_dispatch:", "pull_request:\n  workflow_dispatch:"), "MIG-1"],
    ["workflow path dropped from filter", (t) => t.replace(/^\s+- \.github\/workflows\/migrations\.yml\n/m, ""), "MIG-1"],
    ["job-wide secret env", (t) => t.replace("    steps:", "    env:\n      LEAK: ${{ secrets.SUPABASE_DB_PASSWORD }}\n    steps:"), "A7"],
    ["extra secret", (t) => `${t}\n          X: \${{ secrets.OTHER }}`, "MIG-3"],
    ["secret key used", (t) => `${t}\n          SUPABASE_SECRET_KEY: x`, "MIG-3"],
    ["cancel-in-progress true", (t) => t.replace("cancel-in-progress: false", "cancel-in-progress: true"), "MIG-4"],
    ["db reset added", (t) => `${t}\n      - run: pnpm exec supabase db reset`, "MIG-6"],
    ["push before link", (t) => t.replace(LINK, "X").replace(PUSH, LINK).replace("X", PUSH), "MIG-2"],
    ["expression in run", (t) => t.replace(INSTALL, `${INSTALL} \${{ github.ref }}`), "INJ"],
    ["write permission", (t) => t.replace("contents: read", "contents: write"), "MIG-4"],
  ];
  test.each(cases)("fails when %s", (_name, mutate, rule) => {
    const mutated = mutate(base());
    expect(mutated).not.toBe(base());
    expect(violations(mutated).some((v) => v.startsWith(rule))).toBe(true);
  });
});
