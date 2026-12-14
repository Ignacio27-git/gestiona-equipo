// @vitest-environment node
import { describe, expect, test } from "vitest";

import {
  backupObjectKey,
  buildPlan,
  checkDump,
  readBackupEnv,
  redact,
  renderSummary,
  type BackupEnv,
  type DumpFiles,
} from "./backup-core";

const FIXTURE_ENV = {
  SUPABASE_BACKUP_DB_URL: "postgresql://postgres.ref:p%40ss@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
  B2_REGION: "eu-central-003",
  B2_BUCKET: "club-backups",
  B2_KEY_ID: "akid-fixture",
  B2_APPLICATION_KEY: "secret-fixture-value",
};

function env(overrides: Partial<BackupEnv> = {}): BackupEnv {
  return { ...readBackupEnv(FIXTURE_ENV), ...overrides };
}

const GOOD_FILES: DumpFiles = {
  roles: "CREATE ROLE foo;\n",
  schema: 'CREATE TABLE "public"."teams" ();\nCREATE TABLE "app_private"."backup_heartbeat" ();\n',
  data: 'COPY "auth"."users" (id) FROM stdin;\n\\.\nCOPY "app_private"."backup_heartbeat" (id) FROM stdin;\n\\.\n',
};

describe("readBackupEnv", () => {
  test("parses the five required variables", () => {
    expect(readBackupEnv(FIXTURE_ENV)).toEqual({
      dbUrl: FIXTURE_ENV.SUPABASE_BACKUP_DB_URL,
      region: "eu-central-003",
      bucket: "club-backups",
      accessKeyId: "akid-fixture",
      secretAccessKey: "secret-fixture-value",
      skipKeepalive: false,
    });
  });

  test("names the missing variables, never their values", () => {
    const rest: Record<string, string> = { ...FIXTURE_ENV };
    delete rest.B2_BUCKET;
    delete rest.B2_REGION;
    let message = "";
    try {
      readBackupEnv({ ...rest, B2_KEY_ID: "" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("B2_BUCKET");
    expect(message).toContain("B2_REGION");
    expect(message).toContain("B2_KEY_ID");
    expect(message).not.toContain("SUPABASE_BACKUP_DB_URL");
    expect(message).not.toContain(FIXTURE_ENV.B2_APPLICATION_KEY);
  });

  test.each(["us-west-004", "eu-central-3", "EU-CENTRAL-003", "eu-central-003.evil.com", "eu-central-003/x", "auto", " eu-central-003"])(
    "rejects the non-EU or malformed region %j without echoing the secrets",
    (region) => {
      let message = "";
      try {
        readBackupEnv({ ...FIXTURE_ENV, B2_REGION: region });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain("B2_REGION");
      expect(message).not.toContain(FIXTURE_ENV.B2_APPLICATION_KEY);
    },
  );

  test("accepts any EU Central region number", () => {
    expect(readBackupEnv({ ...FIXTURE_ENV, B2_REGION: "eu-central-004" }).region).toBe("eu-central-004");
  });

  test.each([
    ["true", true],
    ["TRUE", false],
    ["1", false],
    ["false", false],
    ["", false],
    [undefined, false],
  ])("SKIP_KEEPALIVE=%s -> %s (only the exact string true skips)", (value, expected) => {
    expect(readBackupEnv({ ...FIXTURE_ENV, SKIP_KEEPALIVE: value }).skipKeepalive).toBe(expected);
  });
});

describe("backupObjectKey", () => {
  test("is sortable, UTC and carries the .tar.gz.age suffix", () => {
    expect(backupObjectKey(new Date(Date.UTC(2026, 11, 14, 3, 17, 5)))).toBe("daily/backup-2026-12-14T031705Z.tar.gz.age");
  });

  test("uses UTC regardless of the local zone", () => {
    expect(backupObjectKey(new Date("2026-12-14T23:59:59+02:00"))).toBe("daily/backup-2026-12-14T215959Z.tar.gz.age");
  });
});

describe("buildPlan", () => {
  const key = "daily/backup-2026-12-14T031705Z.tar.gz.age";
  const plan = buildPlan(env(), "/tmp/work", key);

  test("keep-alive upserts one heartbeat row through psql with the URL as a single argument", () => {
    expect(plan.keepAlive?.program).toBe("psql");
    expect(plan.keepAlive?.args).toEqual([
      "--no-psqlrc",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      expect.stringMatching(/^insert into app_private\.backup_heartbeat \(id, touched_at\) values \(true, now\(\)\) on conflict \(id\) do update/),
      FIXTURE_ENV.SUPABASE_BACKUP_DB_URL,
    ]);
  });

  test("keep-alive is omitted when skipKeepalive is true", () => {
    expect(buildPlan(env({ skipKeepalive: true }), "/tmp/work", key).keepAlive).toBeNull();
  });

  test("three dumps use --remote, the session pooler URL and the documented flags", () => {
    expect(plan.dumps.map((c) => c.args)).toEqual([
      ["exec", "supabase", "db", "dump", `--remote=${FIXTURE_ENV.SUPABASE_BACKUP_DB_URL}`, "-f", "/tmp/work/roles.sql", "--role-only"],
      ["exec", "supabase", "db", "dump", `--remote=${FIXTURE_ENV.SUPABASE_BACKUP_DB_URL}`, "-f", "/tmp/work/schema.sql"],
      [
        "exec", "supabase", "db", "dump", `--remote=${FIXTURE_ENV.SUPABASE_BACKUP_DB_URL}`, "-f", "/tmp/work/data.sql",
        "--use-copy", "--data-only", "-x", "storage.buckets_vectors", "-x", "storage.vector_indexes",
      ],
    ]);
    for (const dump of plan.dumps) {
      expect(dump.program).toBe("pnpm");
      expect(dump.args.join(" ")).not.toMatch(/--linked|--db-url/);
    }
  });

  test("tar and age encrypt inside the work dir with the committed recipients file", () => {
    expect(plan.tar).toMatchObject({
      program: "tar",
      cwd: "/tmp/work",
      args: ["-czf", "backup-2026-12-14T031705Z.tar.gz", "roles.sql", "schema.sql", "data.sql"],
    });
    expect(plan.encrypt).toMatchObject({
      program: "age",
      args: ["-R", "scripts/backup/recipients.txt", "-o", "/tmp/work/backup-2026-12-14T031705Z.tar.gz.age", "/tmp/work/backup-2026-12-14T031705Z.tar.gz"],
    });
    expect(plan.encryptedPath).toBe("/tmp/work/backup-2026-12-14T031705Z.tar.gz.age");
  });

  test("upload targets the EU B2 endpoint with the region and B2-compatible checksum env", () => {
    expect(plan.upload.program).toBe("aws");
    expect(plan.upload.args).toEqual([
      "s3", "cp", "/tmp/work/backup-2026-12-14T031705Z.tar.gz.age", `s3://club-backups/${key}`,
      "--endpoint-url", "https://s3.eu-central-003.backblazeb2.com", "--region", "eu-central-003", "--only-show-errors",
    ]);
    expect(plan.upload.env).toMatchObject({
      AWS_ACCESS_KEY_ID: "akid-fixture",
      AWS_SECRET_ACCESS_KEY: "secret-fixture-value",
      AWS_REQUEST_CHECKSUM_CALCULATION: "WHEN_REQUIRED",
      AWS_RESPONSE_CHECKSUM_VALIDATION: "WHEN_REQUIRED",
    });
    expect(plan.upload.args.join(" ")).toContain("s3.eu-central-");
  });

  test("head-object verification reads the content length from the same endpoint", () => {
    expect(plan.verify.program).toBe("aws");
    expect(plan.verify.args.slice(0, 2)).toEqual(["s3api", "head-object"]);
    expect(plan.verify.args).toEqual(expect.arrayContaining(["--bucket", "club-backups", "--key", key, "--query", "ContentLength", "--output", "text"]));
    expect(plan.verify.args.join(" ")).toContain("https://s3.eu-central-003.backblazeb2.com");
  });

  test("no command goes through a shell and none deletes objects", () => {
    const all = [plan.keepAlive, ...plan.dumps, plan.tar, plan.encrypt, plan.upload, plan.verify];
    for (const command of all) {
      expect(["sh", "bash", "cmd", "powershell"]).not.toContain(command?.program);
      expect(command?.args.join(" ")).not.toMatch(/\bs3 rm\b|delete-object|\|\||&&|;/);
    }
  });
});

describe("checkDump", () => {
  test("accepts a complete dump", () => {
    expect(checkDump(GOOD_FILES, false)).toEqual([]);
  });

  test.each(["roles", "schema", "data"] as const)("rejects an empty or missing %s file", (name) => {
    expect(checkDump({ ...GOOD_FILES, [name]: "" }, false).join("|")).toContain(name);
    expect(checkDump({ ...GOOD_FILES, [name]: undefined }, false).join("|")).toContain(name);
  });

  test("rejects data without a COPY auth.users statement", () => {
    expect(checkDump({ ...GOOD_FILES, data: 'COPY "public"."teams" (id) FROM stdin;\n' }, true).join("|")).toContain("auth.users");
  });

  test("rejects a schema without any CREATE TABLE", () => {
    expect(checkDump({ ...GOOD_FILES, schema: "SET x;\n" }, true).join("|")).toContain("CREATE TABLE");
  });

  test("requires the heartbeat table and row only when the keep-alive ran", () => {
    const noHeartbeat: DumpFiles = {
      ...GOOD_FILES,
      schema: 'CREATE TABLE "public"."teams" ();\n',
      data: 'COPY "auth"."users" (id) FROM stdin;\n',
    };
    const strict = checkDump(noHeartbeat, false).join("|");
    expect(strict).toContain("backup_heartbeat");
    expect(checkDump(noHeartbeat, true)).toEqual([]);
  });

  test("never echoes dump contents", () => {
    const marker = "PRIVATE-ROW-CONTENT";
    const out = checkDump({ roles: "", schema: marker, data: marker }, false).join("|");
    expect(out).not.toContain(marker);
  });
});

describe("renderSummary", () => {
  const base = { key: "daily/backup-2026-12-14T031705Z.tar.gz.age", createdAt: new Date(Date.UTC(2026, 11, 14, 3, 17, 5)), bytes: 12345, ageVersion: "v1.1.1", cliVersion: "3.5.0" };

  test("lists object, UTC time, size and tool versions", () => {
    const text = renderSummary({ ...base, skipKeepalive: false });
    expect(text).toContain("## Database backup");
    expect(text).toContain("daily/backup-2026-12-14T031705Z.tar.gz.age");
    expect(text).toContain("2026-12-14T03:17:05Z");
    expect(text).toContain("12345");
    expect(text).toContain("3.5.0");
    expect(text).toContain("v1.1.1");
    expect(text).not.toMatch(/keep-alive skipped/i);
  });

  test("notes when the keep-alive was skipped", () => {
    expect(renderSummary({ ...base, skipKeepalive: true })).toMatch(/keep-alive skipped/i);
  });

  test("contains no URL, or secret", () => {
    const text = renderSummary({ ...base, skipKeepalive: false });
    for (const value of Object.values(FIXTURE_ENV)) expect(text).not.toContain(value);
    expect(text).not.toMatch(/postgresql:\/\/|backblazeb2/);
  });
});

describe("redact", () => {
  test("replaces every occurrence of each secret value", () => {
    const secrets = [FIXTURE_ENV.SUPABASE_BACKUP_DB_URL, FIXTURE_ENV.B2_APPLICATION_KEY];
    const text = `failed ${FIXTURE_ENV.B2_APPLICATION_KEY} at ${FIXTURE_ENV.SUPABASE_BACKUP_DB_URL} and ${FIXTURE_ENV.B2_APPLICATION_KEY}`;
    const out = redact(text, secrets);
    expect(out).not.toContain(FIXTURE_ENV.B2_APPLICATION_KEY);
    expect(out).not.toContain("p%40ss");
    expect(out).toContain("***");
  });

  test("ignores empty secrets", () => {
    expect(redact("abc", [""])).toBe("abc");
  });
});
