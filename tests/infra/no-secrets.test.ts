// @vitest-environment node
import { describe, expect, test } from "vitest";

import { listRepoFiles, readRepoFile } from "./helpers/repo";
import { listWorkflows } from "./helpers/workflow";
import { findExternalProviderLiteralSecrets, findSecretLeaks } from "./helpers/secrets";

describe("secret detector (non-vacuous)", () => {
  test.each([
    ["secret key", "SUPABASE_SECRET_KEY=sb_secret_abc123"],
    ["publishable key", "key = sb_publishable_FAKEfixtureValueForTests_0000"],
    ["JWT", "token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig"],
    ["non-empty key assignment", "SUPABASE_PUBLISHABLE_KEY=something"],
    ["age private key", "AGE-SECRET-KEY-1QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ"],
  ])("flags a %s", (_name, text) => {
    expect(findSecretLeaks(text)).not.toEqual([]);
  });

  test.each([
    ["empty key assignment", "SUPABASE_SECRET_KEY="],
    ["prefix mention only", "the sb_publishable_ prefix"],
    ["age public recipient", "age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq"],
    ["plain config", 'project_id = "gestiona-equipo"'],
  ])("does not flag %s", (_name, text) => {
    expect(findSecretLeaks(text)).toEqual([]);
  });

  test("flags a literal external provider secret but accepts env(...)", () => {
    const literal = '[auth.external.apple]\nsecret = "hunter2"\n';
    const viaEnv = '[auth.external.apple]\nsecret = "env(SUPABASE_AUTH_EXTERNAL_APPLE_SECRET)"\n';
    const empty = '[auth.external.apple]\nsecret = ""\n';
    expect(findExternalProviderLiteralSecrets(literal)).toEqual(["auth.external.apple.secret"]);
    expect(findExternalProviderLiteralSecrets(viaEnv)).toEqual([]);
    expect(findExternalProviderLiteralSecrets(empty)).toEqual([]);
  });
});

function scannedFiles(): string[] {
  const supabaseFiles = listRepoFiles("supabase").filter((file) => !file.startsWith("supabase/.temp/"));
  const backupFiles = listRepoFiles("scripts/backup");
  return [".env.example", "package.json", "vercel.json", ...listWorkflows(), ...supabaseFiles, ...backupFiles];
}

describe("tracked infra files carry no secrets", () => {
  test("S2.1 .env.example, package.json, vercel.json, workflows and supabase/** contain no key patterns", () => {
    const files = scannedFiles();
    expect(files).toContain("supabase/config.toml");
    expect(files).toContain("vercel.json");
    expect(files).toContain(".github/workflows/migrations.yml");
    expect(files.some((file) => file.startsWith("supabase/migrations/"))).toBe(true);
    for (const file of files) {
      expect(findSecretLeaks(readRepoFile(file)), file).toEqual([]);
    }
  });

  test("S2.2 config.toml external provider secrets use env(...) only", () => {
    expect(findExternalProviderLiteralSecrets(readRepoFile("supabase/config.toml"))).toEqual([]);
  });
});
