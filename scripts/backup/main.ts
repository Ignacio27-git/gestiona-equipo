// Thin entry of the daily backup (step 1.11): wires the real world into runBackup. Logic lives in
// backup-core.ts and run-backup.ts. Run by .github/workflows/backup.yml.
import { appendFileSync, closeSync, mkdtempSync, openSync, readFileSync, readSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createDefaultRunner, runBackup, type BackupDeps } from "./run-backup";

const deps: BackupDeps = {
  env: process.env,
  run: createDefaultRunner(),
  readText: (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return undefined;
    }
  },
  readHead: (path, bytes) => {
    try {
      const fd = openSync(path, "r");
      try {
        const buffer = Buffer.alloc(bytes);
        const read = readSync(fd, buffer, 0, bytes, 0);
        return buffer.subarray(0, read).toString("latin1");
      } finally {
        closeSync(fd);
      }
    } catch {
      return undefined;
    }
  },
  size: (path) => statSync(path).size,
  mkdtemp: () => mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), "backup-")),
  rm: (path) => rmSync(path, { recursive: true, force: true }),
  appendSummary: (text) => {
    const target = process.env.GITHUB_STEP_SUMMARY;
    if (target) appendFileSync(target, text);
    else console.log(text);
  },
  now: () => new Date(),
  log: (line) => console.log(line),
};

void runBackup(deps).then((code) => {
  process.exitCode = code;
});
