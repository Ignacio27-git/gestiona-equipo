// Pure logic of the daily encrypted backup (step 1.11): environment parsing, object naming, the command plan
// as argv arrays (never a shell string), dump sanity checks, the job summary and secret redaction.
// Wiring (processes, files) lives in run-backup.ts; nothing here touches the outside world.

export const RECIPIENTS_FILE = "scripts/backup/recipients.txt";

const REQUIRED_VARS = [
  "SUPABASE_BACKUP_DB_URL",
  "B2_REGION",
  "B2_BUCKET",
  "B2_KEY_ID",
  "B2_APPLICATION_KEY",
] as const;

/** Only Backblaze B2 EU Central regions are accepted (e.g. eu-central-003): data of minors stays in the EU. */
const EU_B2_REGION = /^eu-central-\d{3}$/;

export type BackupEnv = {
  dbUrl: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Spike / first-run only: skips the keep-alive write and the checks that depend on the heartbeat table. */
  skipKeepalive: boolean;
};

export type Command = {
  program: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
};

export type BackupPlan = {
  keepAlive: Command | null;
  dumps: Command[];
  tar: Command;
  encrypt: Command;
  encryptedPath: string;
  upload: Command;
  verify: Command;
};

export type DumpFiles = { roles?: string; schema?: string; data?: string };

/** Reads the job environment. Throws naming the missing variables, never their values. */
export function readBackupEnv(source: Record<string, string | undefined>): BackupEnv {
  const missing = REQUIRED_VARS.filter((name) => !source[name]);
  if (missing.length > 0) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  const region = source.B2_REGION as string;
  if (!EU_B2_REGION.test(region)) throw new Error("B2_REGION must be an EU Central Backblaze region (eu-central-NNN)");
  return {
    dbUrl: source.SUPABASE_BACKUP_DB_URL as string,
    region,
    bucket: source.B2_BUCKET as string,
    accessKeyId: source.B2_KEY_ID as string,
    secretAccessKey: source.B2_APPLICATION_KEY as string,
    skipKeepalive: source.SKIP_KEEPALIVE === "true",
  };
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

/** `daily/backup-YYYY-MM-DDTHHMMSSZ.tar.gz.age`, always in UTC so names sort chronologically. */
export function backupObjectKey(now: Date): string {
  const date = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
  const time = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return `daily/backup-${date}T${time}Z.tar.gz.age`;
}

const KEEP_ALIVE_SQL =
  "insert into app_private.backup_heartbeat (id, touched_at) values (true, now()) on conflict (id) do update set touched_at = excluded.touched_at";

/** Every command of the run as an argv array. `workDir` is a directory inside the runner's temp area. */
export function buildPlan(env: BackupEnv, workDir: string, key: string): BackupPlan {
  const endpoint = `https://s3.${env.region}.backblazeb2.com`;
  const tarName = (key.split("/").pop() as string).replace(/\.age$/, "");
  const encryptedPath = `${workDir}/${tarName}.age`;
  const dump = (file: string, extra: string[]): Command => ({
    program: "pnpm",
    args: ["exec", "supabase", "db", "dump", `--remote=${env.dbUrl}`, "-f", `${workDir}/${file}`, ...extra],
  });
  return {
    keepAlive: env.skipKeepalive
      ? null
      : { program: "psql", args: ["--no-psqlrc", "-v", "ON_ERROR_STOP=1", "-c", KEEP_ALIVE_SQL, env.dbUrl] },
    dumps: [
      dump("roles.sql", ["--role-only"]),
      dump("schema.sql", []),
      dump("data.sql", ["--use-copy", "--data-only", "-x", "storage.buckets_vectors", "-x", "storage.vector_indexes"]),
    ],
    tar: { program: "tar", cwd: workDir, args: ["-czf", tarName, "roles.sql", "schema.sql", "data.sql"] },
    encrypt: {
      program: "age",
      args: ["-R", RECIPIENTS_FILE, "-o", encryptedPath, `${workDir}/${tarName}`],
    },
    encryptedPath,
    upload: {
      program: "aws",
      args: ["s3", "cp", encryptedPath, `s3://${env.bucket}/${key}`, "--endpoint-url", endpoint, "--region", env.region, "--only-show-errors"],
      env: awsEnv(env),
    },
    verify: {
      program: "aws",
      args: [
        "s3api", "head-object", "--bucket", env.bucket, "--key", key, "--endpoint-url", endpoint,
        "--region", env.region, "--query", "ContentLength", "--output", "text",
      ],
      env: awsEnv(env),
    },
  };
}

function awsEnv(env: BackupEnv): Record<string, string> {
  return {
    AWS_ACCESS_KEY_ID: env.accessKeyId,
    AWS_SECRET_ACCESS_KEY: env.secretAccessKey,
    AWS_REQUEST_CHECKSUM_CALCULATION: "WHEN_REQUIRED",
    AWS_RESPONSE_CHECKSUM_VALIDATION: "WHEN_REQUIRED",
  };
}

/** Violations found in the three dump files (empty = ok). Never includes any dump content. */
export function checkDump(files: DumpFiles, skipKeepalive: boolean): string[] {
  const found: string[] = [];
  for (const name of ["roles", "schema", "data"] as const) {
    if (!files[name]) found.push(`${name}.sql is missing or empty`);
  }
  const schema = files.schema ?? "";
  const data = files.data ?? "";
  if (schema && !/CREATE TABLE/.test(schema)) found.push("schema.sql has no CREATE TABLE statement");
  if (data && !/^COPY "?auth"?\."?users"?/m.test(data)) found.push("data.sql has no COPY auth.users statement");
  if (!skipKeepalive) {
    if (schema && !/backup_heartbeat/.test(schema)) found.push("schema.sql does not contain the backup_heartbeat table");
    if (data && !/^COPY "?app_private"?\."?backup_heartbeat"?/m.test(data)) {
      found.push("data.sql has no COPY app_private.backup_heartbeat statement");
    }
  }
  return found;
}

export type SummaryInput = {
  key: string;
  createdAt: Date;
  bytes: number;
  ageVersion: string;
  cliVersion: string;
  skipKeepalive: boolean;
};

/** Markdown for $GITHUB_STEP_SUMMARY. Object name and UTC time only: no URL or credentials. */
export function renderSummary(input: SummaryInput): string {
  const created = input.createdAt.toISOString().replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "## Database backup",
    "",
    "| Object | Created (UTC) | Size (bytes) | Supabase CLI | age |",
    "|---|---|---|---|---|",
    `| ${input.key} | ${created} | ${input.bytes} | ${input.cliVersion} | ${input.ageVersion} |`,
  ];
  if (input.skipKeepalive) lines.push("", "Keep-alive skipped (manual run with skip_keepalive).");
  return `${lines.join("\n")}\n`;
}

/** Replaces every occurrence of each non-empty secret value with `***`. */
export function redact(text: string, secrets: readonly string[]): string {
  return secrets.filter(Boolean).reduce((out, secret) => out.split(secret).join("***"), text);
}
