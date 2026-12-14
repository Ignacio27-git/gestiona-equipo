// Wiring of the daily backup (step 1.11): runs the plan from backup-core with injected side effects so the
// whole flow is testable with a fake runner. Entry point: main.ts. Secrets are never logged: only step
// labels are printed, and process output is redacted before it reaches the log.
import { spawnSync } from "node:child_process";

import {
  backupObjectKey,
  buildPlan,
  checkDump,
  readBackupEnv,
  redact,
  renderSummary,
  type BackupEnv,
  type Command,
} from "./backup-core";

export type RunResult = { status: number | null; stdout: string; stderr: string };

export type BackupDeps = {
  env: Record<string, string | undefined>;
  run: (command: Command) => RunResult;
  /** Text of a file, or undefined when it does not exist. */
  readText: (path: string) => string | undefined;
  /** First `bytes` bytes of a file as latin1 text, or undefined when unreadable. */
  readHead: (path: string, bytes: number) => string | undefined;
  size: (path: string) => number;
  mkdtemp: () => string;
  rm: (path: string) => void;
  appendSummary: (text: string) => void;
  now: () => Date;
  log: (line: string) => void;
};

type Spawn = (program: string, args: string[], options: Record<string, unknown>) => {
  status: number | null;
  stdout: string | null;
  stderr: string | null;
  error?: Error;
};

const AGE_HEADER = "age-encryption.org/v1";

/** Process runner: argv array, never a shell; the command env is layered over the base env. */
export function createRunner(spawn: Spawn, baseEnv: Record<string, string | undefined>): (command: Command) => RunResult {
  return (command) => {
    const result = spawn(command.program, command.args, {
      shell: false,
      cwd: command.cwd,
      env: { ...baseEnv, ...command.env },
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) return { status: result.status ?? 1, stdout: "", stderr: result.error.message };
    return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  };
}

export function createDefaultRunner(): (command: Command) => RunResult {
  return createRunner(spawnSync as unknown as Spawn, process.env);
}

class StepError extends Error {}

/** Runs the whole backup. Returns the process exit code: 0 only when the encrypted object is verified in R2. */
export async function runBackup(deps: BackupDeps): Promise<number> {
  let env: BackupEnv;
  try {
    env = readBackupEnv(deps.env);
  } catch (error) {
    deps.log(`backup: ${(error as Error).message}`);
    return 1;
  }
  const secrets = [env.dbUrl, env.secretAccessKey, env.accessKeyId, env.accountId, env.bucket];
  const log = (line: string) => deps.log(redact(line, secrets));

  const step = (label: string, command: Command): RunResult => {
    log(`backup: ${label}`);
    const result = deps.run(command);
    if (result.status !== 0) {
      const detail = result.stderr.trim();
      if (detail) log(detail);
      throw new StepError(`${label} failed (exit ${result.status ?? "none"})`);
    }
    return result;
  };
  const versionOf = (command: Command): string => {
    try {
      const result = deps.run(command);
      return result.status === 0 ? result.stdout.trim().split("\n")[0] || "unknown" : "unknown";
    } catch {
      return "unknown";
    }
  };

  const workDir = deps.mkdtemp();
  try {
    const createdAt = deps.now();
    const key = backupObjectKey(createdAt);
    const plan = buildPlan(env, workDir, key);

    if (plan.keepAlive) step("keep-alive write", plan.keepAlive);
    else log("backup: keep-alive skipped");
    for (const [index, dump] of plan.dumps.entries()) step(`dump ${["roles", "schema", "data"][index]}`, dump);

    const violations = checkDump(
      {
        roles: deps.readText(`${workDir}/roles.sql`),
        schema: deps.readText(`${workDir}/schema.sql`),
        data: deps.readText(`${workDir}/data.sql`),
      },
      env.skipKeepalive,
    );
    if (violations.length > 0) {
      for (const violation of violations) log(`backup: sanity check failed: ${violation}`);
      throw new StepError("sanity checks failed");
    }

    step("archive", plan.tar);
    step("encrypt", plan.encrypt);
    if (!(deps.readHead(plan.encryptedPath, AGE_HEADER.length) ?? "").startsWith(AGE_HEADER)) {
      throw new StepError("encrypted file does not look like an age file");
    }
    step("upload", plan.upload);

    const bytes = deps.size(plan.encryptedPath);
    const remote = Number(step("verify upload size", plan.verify).stdout.trim());
    if (remote !== bytes) throw new StepError(`remote size ${remote} differs from local size ${bytes}`);

    deps.appendSummary(
      renderSummary({
        key,
        createdAt,
        bytes,
        ageVersion: versionOf({ program: "age", args: ["--version"] }),
        cliVersion: versionOf({ program: "pnpm", args: ["exec", "supabase", "--version"] }),
        skipKeepalive: env.skipKeepalive,
      }),
    );
    log(`backup: done ${key}`);
    return 0;
  } catch (error) {
    log(`backup: ${error instanceof StepError ? error.message : `unexpected error: ${(error as Error).message}`}`);
    return 1;
  } finally {
    try {
      deps.rm(workDir);
    } catch {
      log("backup: could not remove the temporary directory");
    }
  }
}
