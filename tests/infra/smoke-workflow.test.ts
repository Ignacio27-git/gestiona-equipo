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
  stepUsing,
  topLevelBlock,
} from "./helpers/workflow";

const SMOKE_PATH = `${WORKFLOWS_DIR}/smoke.yml`;
const SMOKE_COMMANDS = [
  "pnpm install --frozen-lockfile",
  "pnpm exec playwright install --with-deps chromium",
  "pnpm test:smoke",
];

/** Every property of the smoke workflow contract, as violations (empty = conforming). */
function violations(raw: string): string[] {
  const text = normalizeWorkflow(raw);
  const found: string[] = [];

  // SMK-1 triggers.
  const on = topLevelBlock(text, "on");
  if (!/^\s+repository_dispatch:\s*\n\s+types:\s*\[\s*vercel\.deployment\.success\s*\]\s*$/m.test(on)) {
    found.push("SMK-1 repository_dispatch vercel.deployment.success missing");
  }
  if (!/^\s+workflow_dispatch:/m.test(on)) found.push("SMK-1 workflow_dispatch missing");
  if (!/^\s+url:\s*$/m.test(on)) found.push("SMK-1 url input missing");
  if (!/^\s+required:\s*false\s*$/m.test(on)) found.push("SMK-1 url input must declare required: false");
  if (/required:\s*true/.test(on)) found.push("SMK-1 url input must not be required");
  if (/^\s+(push|pull_request|pull_request_target):/m.test(on)) found.push("SMK-1 push or pull_request trigger present");

  // SMK-4 permissions, no secrets, no bypass.
  if (!/^\s+contents:\s*read\s*$/m.test(topLevelBlock(text, "permissions"))) found.push("SMK-4 contents: read missing");
  if (/:\s*write\b/.test(text)) found.push("SMK-4 write permission present");
  if (secretNames(text).length > 0 || /\bsecrets\./.test(text)) found.push("SMK-4 secrets referenced");
  if (/x-vercel-protection-bypass|protection-bypass/i.test(text)) found.push("SMK-4 protection bypass referenced");
  if (/^\s+environment:/m.test(text)) found.push("SMK-4 environment declared");

  // Concurrency (A9).
  const concurrency = topLevelBlock(text, "concurrency");
  if (!/group:.*github\.workflow/.test(concurrency)) found.push("A9 concurrency group missing");
  if (!/cancel-in-progress:\s*true\s*$/m.test(concurrency)) found.push("A9 cancel-in-progress is not true");

  // Job shape.
  if (JSON.stringify(jobNames(text)) !== JSON.stringify(["smoke"])) found.push("SMK-5 jobs are not exactly smoke");
  const job = jobBlock(text, "smoke");
  if (job === "") return [...found, "SMK-5 smoke job missing"];
  if (!/^\s+timeout-minutes:\s*10\s*$/m.test(job)) found.push("SMK-5 timeout-minutes: 10 missing");

  // SMK-2 production-only filter; manual runs not blocked.
  const cond = /^\s+if:\s*(.+)$/m.exec(job)?.[1] ?? "";
  if (!/github\.event_name\s*==\s*'workflow_dispatch'/.test(cond)) found.push("SMK-2 manual runs are blocked by the filter");
  if (!/github\.event\.client_payload\.environment\s*==\s*'production'/.test(cond)) found.push("SMK-2 production filter missing");

  // SMK-3 target URL: input or variable, never the payload; guarded by the resolver.
  if (!/^\s+BASE_URL:\s*\$\{\{\s*inputs\.url\s*\|\|\s*vars\.PRODUCTION_URL\s*\}\}\s*$/m.test(job)) {
    found.push("SMK-3 BASE_URL must be inputs.url || vars.PRODUCTION_URL");
  }
  if (/client_payload\.(url|[a-z_.]*url)/i.test(text)) found.push("SMK-3 target taken from the payload");

  // SMK-5 steps.
  if (JSON.stringify(runCommands(job)) !== JSON.stringify(SMOKE_COMMANDS)) found.push("SMK-5 run commands differ");
  if (stepUsing(job, "actions/checkout") === "") found.push("SMK-5 checkout missing");
  if (stepUsing(job, "pnpm/action-setup") === "") found.push("SMK-5 pnpm setup missing");
  if (!/node-version-file:\s*\.nvmrc\s*$/m.test(stepUsing(job, "actions/setup-node"))) found.push("SMK-5 node-version-file: .nvmrc missing");
  if (/^\s+needs:/m.test(job)) found.push("SMK-5 job has needs");
  const upload = stepUsing(job, "actions/upload-artifact");
  if (!/if:\s*failure\(\)/.test(upload) || !/name:\s*playwright-smoke-results/.test(upload)) found.push("SMK-5 failure artifact upload missing");

  // Injection: expression values only through env, never in run lines.
  if (runCommands(text).some((cmd) => cmd.includes("${{"))) found.push("INJ expression inside run");
  return found;
}

describe("smoke.yml contract", () => {
  test("file exists and conforms", () => {
    expect(repoFileExists(SMOKE_PATH)).toBe(true);
    expect(violations(readWorkflow(SMOKE_PATH))).toEqual([]);
  });
});

describe("smoke.yml detector (non-vacuous)", () => {
  const base = () => (repoFileExists(SMOKE_PATH) ? readWorkflow(SMOKE_PATH) : "");
  const cases: Array<[string, (t: string) => string, string]> = [
    ["PR trigger added", (t) => t.replace("workflow_dispatch:", "pull_request:\n  workflow_dispatch:"), "SMK-1"],
    ["url input required", (t) => t.replace("required: false", "required: true"), "SMK-1"],
    ["payload url as target", (t) => t.replace("inputs.url || vars.PRODUCTION_URL", "github.event.client_payload.url"), "SMK-3"],
    ["secret referenced", (t) => `${t}\n# x\n  Z: \${{ secrets.TOKEN }}`, "SMK-4"],
    ["production filter dropped", (t) => t.replace(/ \|\| github\.event\.client_payload\.environment == 'production'/, ""), "SMK-2"],
    ["manual runs blocked", (t) => t.replace("github.event_name == 'workflow_dispatch' || ", ""), "SMK-2"],
    ["write permission", (t) => t.replace("contents: read", "contents: write"), "SMK-4"],
    ["expression in run", (t) => t.replace("pnpm test:smoke", "pnpm test:smoke ${{ inputs.url }}"), "INJ"],
    ["runs the full suite", (t) => t.replace("pnpm test:smoke", "pnpm test:e2e"), "SMK-5"],
  ];
  test.each(cases)("fails when %s", (_name, mutate, rule) => {
    const mutated = mutate(base());
    expect(mutated).not.toBe(base());
    expect(violations(mutated).some((v) => v.startsWith(rule))).toBe(true);
  });
});
