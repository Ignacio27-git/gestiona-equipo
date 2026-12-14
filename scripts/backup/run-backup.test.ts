// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import type { Command } from "./backup-core";
import { createRunner, runBackup, type BackupDeps, type RunResult } from "./run-backup";

const SECRETS = {
  SUPABASE_BACKUP_DB_URL: "postgresql://postgres.ref:hunter2pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
  R2_ACCOUNT_ID: "acct123",
  R2_BUCKET: "club-backups",
  R2_ACCESS_KEY_ID: "akid-fixture",
  R2_SECRET_ACCESS_KEY: "secret-fixture-value",
};

const WORK = "/tmp/backup-XXXX";
const OK: RunResult = { status: 0, stdout: "", stderr: "" };

const FILES: Record<string, string> = {
  [`${WORK}/roles.sql`]: "CREATE ROLE foo;\n",
  [`${WORK}/schema.sql`]: 'CREATE TABLE "app_private"."backup_heartbeat" ();\n',
  [`${WORK}/data.sql`]: 'COPY "auth"."users" (id) FROM stdin;\nCOPY "app_private"."backup_heartbeat" (id) FROM stdin;\n',
};

type Options = {
  env?: Record<string, string | undefined>;
  files?: Record<string, string | undefined>;
  failOn?: (command: Command) => RunResult | undefined;
  header?: string;
  headLength?: string;
  size?: number;
  throwOn?: (command: Command) => boolean;
};

function setup(options: Options = {}) {
  const commands: Command[] = [];
  const logs: string[] = [];
  const summaries: string[] = [];
  const rm = vi.fn();
  const mkdtemp = vi.fn(() => WORK);
  const files = { ...FILES, ...options.files };
  const deps: BackupDeps = {
    env: options.env ?? SECRETS,
    run: (command) => {
      commands.push(command);
      if (options.throwOn?.(command)) throw new Error(`spawn failed with ${SECRETS.R2_SECRET_ACCESS_KEY}`);
      const failure = options.failOn?.(command);
      if (failure) return failure;
      if (command.args.includes("--version")) return { status: 0, stdout: "9.9.9\n", stderr: "" };
      if (command.args[1] === "head-object") return { status: 0, stdout: `${options.headLength ?? "4096"}\n`, stderr: "" };
      return OK;
    },
    readText: (path) => files[path],
    readHead: () => options.header ?? "age-encryption.org/v1\n-> X25519 abc",
    size: () => options.size ?? 4096,
    mkdtemp,
    rm,
    appendSummary: (text) => summaries.push(text),
    now: () => new Date(Date.UTC(2026, 11, 14, 3, 17, 5)),
    log: (line) => logs.push(line),
  };
  return { deps, commands, logs, summaries, rm, mkdtemp };
}

const isUpload = (c: Command) => c.program === "aws" && c.args[1] === "cp";
const isPsql = (c: Command) => c.program === "psql";
const isDump = (c: Command) => c.args.includes("dump");
const isTar = (c: Command) => c.program === "tar";
const isAge = (c: Command) => c.program === "age" && !c.args.includes("--version");
const isHead = (c: Command) => c.args[1] === "head-object";
const fail = (match: (c: Command) => boolean): Options["failOn"] => (c) => (match(c) ? { status: 2, stdout: "", stderr: "boom" } : undefined);

describe("runBackup success path", () => {
  test("runs keep-alive, three dumps, tar, encrypt, upload, verify in order and exits 0", async () => {
    const { deps, commands, summaries } = setup();
    expect(await runBackup(deps)).toBe(0);
    const sequence = commands
      .filter((c) => !c.args.includes("--version"))
      .map((c) => (isPsql(c) ? "psql" : isDump(c) ? "dump" : isTar(c) ? "tar" : isAge(c) ? "age" : isUpload(c) ? "upload" : isHead(c) ? "head" : "?"));
    expect(sequence).toEqual(["psql", "dump", "dump", "dump", "tar", "age", "upload", "head"]);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toContain("daily/backup-2026-12-14T031705Z.tar.gz.age");
    expect(summaries[0]).toContain("9.9.9");
  });

  test("removes the temp dir exactly once", async () => {
    const { deps, rm } = setup();
    await runBackup(deps);
    expect(rm).toHaveBeenCalledTimes(1);
    expect(rm).toHaveBeenCalledWith(WORK);
  });

  test("scheduled default (SKIP_KEEPALIVE unset) always runs the keep-alive", async () => {
    const { deps, commands } = setup({ env: { ...SECRETS, SKIP_KEEPALIVE: undefined } });
    await runBackup(deps);
    expect(commands.some(isPsql)).toBe(true);
  });
});

describe("runBackup skip_keepalive", () => {
  test("SKIP_KEEPALIVE=true runs no psql, still dumps, encrypts and uploads, and notes it in the summary", async () => {
    const files = {
      [`${WORK}/schema.sql`]: 'CREATE TABLE "public"."teams" ();\n',
      [`${WORK}/data.sql`]: 'COPY "auth"."users" (id) FROM stdin;\n',
    };
    const { deps, commands, summaries } = setup({ env: { ...SECRETS, SKIP_KEEPALIVE: "true" }, files });
    expect(await runBackup(deps)).toBe(0);
    expect(commands.some(isPsql)).toBe(false);
    expect(commands.filter(isDump)).toHaveLength(3);
    expect(commands.some(isAge)).toBe(true);
    expect(commands.some(isUpload)).toBe(true);
    expect(summaries[0]).toMatch(/keep-alive skipped/i);
  });

  test("any other value of SKIP_KEEPALIVE keeps the keep-alive on", async () => {
    const { deps, commands } = setup({ env: { ...SECRETS, SKIP_KEEPALIVE: "yes" } });
    await runBackup(deps);
    expect(commands.some(isPsql)).toBe(true);
  });
});

describe("runBackup failure handling", () => {
  test("a failing keep-alive fails the job before any dump", async () => {
    const { deps, commands } = setup({ failOn: fail(isPsql) });
    expect(await runBackup(deps)).toBe(1);
    expect(commands.some(isDump)).toBe(false);
    expect(commands.some(isUpload)).toBe(false);
  });

  test.each([
    ["a dump", isDump],
    ["tar", isTar],
    ["age", isAge],
    ["the upload", isUpload],
    ["head-object", isHead],
  ])("%s failing fails the job, never uploads on the way and cleans up", async (_name, match) => {
    const { deps, commands, rm, summaries } = setup({ failOn: fail(match) });
    expect(await runBackup(deps)).toBe(1);
    if (match !== isUpload && match !== isHead) expect(commands.some(isUpload)).toBe(false);
    expect(summaries).toEqual([]);
    expect(rm).toHaveBeenCalledWith(WORK);
  });

  test.each([
    ["empty schema", { [`${WORK}/schema.sql`]: "" }],
    ["missing roles", { [`${WORK}/roles.sql`]: undefined }],
    ["data without auth.users", { [`${WORK}/data.sql`]: 'COPY "app_private"."backup_heartbeat" (id) FROM stdin;\n' }],
    ["data without the heartbeat row", { [`${WORK}/data.sql`]: 'COPY "auth"."users" (id) FROM stdin;\n' }],
  ])("sanity check fails on %s: no tar, no encryption, no upload", async (_name, files) => {
    const { deps, commands, rm } = setup({ files });
    expect(await runBackup(deps)).toBe(1);
    expect(commands.some(isTar)).toBe(false);
    expect(commands.some(isAge)).toBe(false);
    expect(commands.some(isUpload)).toBe(false);
    expect(rm).toHaveBeenCalledWith(WORK);
  });

  test("an encrypted file without the age header is never uploaded", async () => {
    const { deps, commands } = setup({ header: "not encrypted" });
    expect(await runBackup(deps)).toBe(1);
    expect(commands.some(isUpload)).toBe(false);
  });

  test("a remote size different from the local size fails the job and writes no summary", async () => {
    const { deps, summaries } = setup({ headLength: "1" });
    expect(await runBackup(deps)).toBe(1);
    expect(summaries).toEqual([]);
  });

  test("missing environment fails before creating a temp dir and names the variables", async () => {
    const { deps, mkdtemp, logs, commands } = setup({ env: { ...SECRETS, R2_BUCKET: "" } });
    expect(await runBackup(deps)).toBe(1);
    expect(mkdtemp).not.toHaveBeenCalled();
    expect(commands).toEqual([]);
    expect(logs.join("\n")).toContain("R2_BUCKET");
  });

  test("an exception from the runner still cleans up and fails", async () => {
    const { deps, rm } = setup({ throwOn: isDump });
    expect(await runBackup(deps)).toBe(1);
    expect(rm).toHaveBeenCalledWith(WORK);
  });
});

describe("runBackup secrecy", () => {
  const allSecretValues = Object.values(SECRETS);

  test("success output (logs and summary) holds no secret value", async () => {
    const { deps, logs, summaries } = setup();
    await runBackup(deps);
    const output = [...logs, ...summaries].join("\n");
    for (const value of allSecretValues) expect(output).not.toContain(value);
    expect(output).not.toMatch(/postgresql:\/\//);
  });

  test("failure output redacts secrets from stderr and exceptions", async () => {
    const stderr = `connect ${SECRETS.SUPABASE_BACKUP_DB_URL} key ${SECRETS.R2_SECRET_ACCESS_KEY}`;
    const failing = setup({ failOn: (c) => (isDump(c) ? { status: 1, stdout: "", stderr } : undefined) });
    await runBackup(failing.deps);
    const thrown = setup({ throwOn: isUpload });
    await runBackup(thrown.deps);
    for (const output of [failing.logs.join("\n"), thrown.logs.join("\n")]) {
      for (const value of allSecretValues) expect(output).not.toContain(value);
    }
    expect(failing.logs.join("\n")).toContain("***");
  });

  test("logs step labels, never the command line", async () => {
    const { deps, logs } = setup();
    await runBackup(deps);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.join("\n")).not.toContain("--remote");
  });
});

describe("createRunner", () => {
  test("spawns argv without a shell, merging the command env over the process env", () => {
    const spawn = vi.fn(() => ({ status: 0, stdout: "out", stderr: "err" }));
    const run = createRunner(spawn as never, { PATH: "/bin", KEEP: "1" });
    const result = run({ program: "aws", args: ["s3", "cp"], cwd: "/w", env: { AWS_ACCESS_KEY_ID: "x" } });
    expect(spawn).toHaveBeenCalledTimes(1);
    const [program, args, options] = spawn.mock.calls[0] as unknown as [string, string[], Record<string, unknown>];
    expect(program).toBe("aws");
    expect(args).toEqual(["s3", "cp"]);
    expect(options.shell).toBe(false);
    expect(options.cwd).toBe("/w");
    expect(options.env).toEqual({ PATH: "/bin", KEEP: "1", AWS_ACCESS_KEY_ID: "x" });
    expect(result).toEqual({ status: 0, stdout: "out", stderr: "err" });
  });

  test("reports a spawn error as a failed result", () => {
    const spawn = vi.fn(() => ({ status: null, stdout: "", stderr: "", error: new Error("ENOENT") }));
    const run = createRunner(spawn as never, {});
    expect(run({ program: "nope", args: [] }).status).not.toBe(0);
  });
});
