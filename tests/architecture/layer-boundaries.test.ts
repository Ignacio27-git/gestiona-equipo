// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";

const IMPORT_RULE = "@typescript-eslint/no-restricted-imports";
const SYNTAX_RULE = "no-restricted-syntax";

type Case = {
  name: string;
  filePath: string;
  code: string;
  /** Rule id that must report an error; null means the file must be clean. */
  expectedRule: string | null;
  /** Message the expected rule must report, pinning which layer pattern fired. */
  expectedMessage?: string;
};

const eslint = new ESLint();

async function errors(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((message) => message.severity === 2);
}

async function errorRuleIds(filePath: string, code: string): Promise<string[]> {
  return (await errors(filePath, code)).map((message) => message.ruleId ?? "parse-error");
}

const forbidden: Case[] = [
  {
    name: "domain cannot import react",
    filePath: "src/domain/x.ts",
    code: 'import React from "react";\nexport const v = React;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot import supabase",
    filePath: "src/domain/x.ts",
    code: 'import { createClient } from "@supabase/supabase-js";\nexport const v = createClient;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot import dexie",
    filePath: "src/domain/x.ts",
    code: 'import Dexie from "dexie";\nexport const v = Dexie;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot import infrastructure through the alias",
    filePath: "src/domain/x.ts",
    code: 'import { y } from "@/infrastructure/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot reach application with a parent-relative path",
    filePath: "src/domain/x.ts",
    code: 'import { y } from "../application/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "application cannot import infrastructure",
    filePath: "src/application/x.ts",
    code: 'import { y } from "@/infrastructure/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "application cannot import app",
    filePath: "src/application/x.ts",
    code: 'import { y } from "@/app/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "infrastructure cannot import react",
    filePath: "src/infrastructure/x.ts",
    code: 'import React from "react";\nexport const v = React;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "infrastructure cannot import app",
    filePath: "src/infrastructure/x.ts",
    code: 'import { y } from "@/app/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "app cannot import infrastructure",
    filePath: "src/app/x.tsx",
    code: 'import { y } from "@/infrastructure/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "app cannot import domain values",
    filePath: "src/app/x.tsx",
    code: 'import { y } from "@/domain/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "app cannot use parent-relative imports",
    filePath: "src/app/x/y.tsx",
    code: 'import { y } from "../x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot read the clock with Date.now()",
    filePath: "src/domain/x.ts",
    code: "export const now = Date.now();\n",
    expectedRule: SYNTAX_RULE,
  },
  {
    name: "domain cannot read the clock with new Date()",
    filePath: "src/domain/x.ts",
    code: "export const now = new Date();\n",
    expectedRule: SYNTAX_RULE,
  },
  {
    name: "domain cannot import next subpaths",
    filePath: "src/domain/x.ts",
    code: 'import { cookies } from "next/headers";\nexport const v = cookies;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot import app through the alias",
    filePath: "src/domain/x.ts",
    code: 'import { y } from "@/app/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain cannot climb two folders with a relative path",
    filePath: "src/domain/a/b.ts",
    code: 'import { y } from "../../infrastructure/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "application cannot import react",
    filePath: "src/application/x.ts",
    code: 'import React from "react";\nexport const v = React;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "infrastructure cannot use parent-relative imports",
    filePath: "src/infrastructure/a/x.ts",
    code: 'import { y } from "../y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "app cannot import domain values with a mixed import",
    filePath: "src/app/x.tsx",
    code: 'import { y, type Y } from "@/domain/x";\nexport const v: Y = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "infrastructure cannot deep-import the rfaf adapter internals",
    filePath: "src/infrastructure/other/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf/client";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "scripts cannot deep-import the rfaf adapter internals",
    filePath: "scripts/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf/client";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "scripts cannot import react",
    filePath: "scripts/x.ts",
    code: 'import React from "react";\nexport const v = React;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "scripts cannot import next",
    filePath: "scripts/x.ts",
    code: 'import { cookies } from "next/headers";\nexport const v = cookies;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "domain/match cannot import application",
    filePath: "src/domain/match/x.ts",
    code: 'import { y } from "@/application/match/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "The domain depends on nothing else.",
  },
  {
    name: "domain/match cannot import the in-memory adapter",
    filePath: "src/domain/match/x.ts",
    code: 'import { y } from "@/infrastructure/memory/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "The domain depends on nothing else.",
  },
  {
    name: "application/match cannot import infrastructure",
    filePath: "src/application/match/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application reaches adapters through ports.",
  },
  {
    name: "application source cannot import the in-memory adapter",
    filePath: "src/application/match/x.ts",
    code: 'import { y } from "@/infrastructure/memory/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application reaches adapters through ports.",
  },
  {
    name: "application tests cannot import adapters other than the in-memory one",
    filePath: "src/application/match/x.test.ts",
    code: 'import { y } from "@/infrastructure/rfaf";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application tests may only use the in-memory adapter.",
  },
];

const allowed: Case[] = [
  {
    name: "application can import domain",
    filePath: "src/application/x.ts",
    code: 'import { y } from "@/domain/y";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "app can import domain types",
    filePath: "src/app/x.tsx",
    code: 'import type { Y } from "@/domain/x";\nexport type V = Y;\n',
    expectedRule: null,
  },
  {
    name: "app can import react, next and application",
    filePath: "src/app/x.tsx",
    code: [
      'import { useState } from "react";',
      'import Link from "next/link";',
      'import { run } from "@/application/run";',
      "export const v = [useState, Link, run];",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "infrastructure can import next/headers",
    filePath: "src/infrastructure/x.ts",
    code: 'import { cookies } from "next/headers";\nexport const v = cookies;\n',
    expectedRule: null,
  },
  {
    name: "infrastructure can import domain and application",
    filePath: "src/infrastructure/x.ts",
    code: [
      'import { y } from "@/domain/y";',
      'import { z } from "@/application/y";',
      "export const v = [y, z];",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "domain can import a sibling in the same folder",
    filePath: "src/domain/x.ts",
    code: 'import { y } from "./y";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "domain can run pure code that receives instants as data",
    filePath: "src/domain/x.ts",
    code: "export const next = (instant: number) => instant + 1000;\n",
    expectedRule: null,
  },
  {
    name: "domain can import domain through the alias",
    filePath: "src/domain/a/x.ts",
    code: 'import { y } from "@/domain/b/y";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "application tests can import the in-memory adapter",
    filePath: "src/application/match/x.test.ts",
    code: 'import { y } from "@/infrastructure/memory/x";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "infrastructure/memory can import application ports",
    filePath: "src/infrastructure/memory/x.ts",
    code: 'import type { Y } from "@/application/match/y";\nexport type V = Y;\n',
    expectedRule: null,
  },
  {
    name: "application can import a sibling in the same folder",
    filePath: "src/application/x.ts",
    code: 'import { y } from "./y";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "infrastructure can import the rfaf public entry",
    filePath: "src/infrastructure/other/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "scripts can import the rfaf public entry and application ports",
    filePath: "scripts/x.ts",
    code: [
      'import { y } from "@/infrastructure/rfaf";',
      'import type { Z } from "@/application/importer/team-importer";',
      "export const v: Z = y;",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "domain can build a date from an instant it receives",
    filePath: "src/domain/x.ts",
    code: "export const at = (instant: number) => new Date(instant);\n",
    expectedRule: null,
  },
];

describe("layer boundaries (ESLint)", () => {
  test.each(forbidden)("$name", async ({ filePath, code, expectedRule, expectedMessage }) => {
    const reported = await errors(filePath, code);
    expect(reported.map((message) => message.ruleId)).toContain(expectedRule);
    if (expectedMessage !== undefined) {
      expect(reported).toContainEqual(
        expect.objectContaining({ ruleId: expectedRule, message: expect.stringContaining(expectedMessage) }),
      );
    }
  });

  test.each(allowed)("$name", async ({ filePath, code }) => {
    expect(await errorRuleIds(filePath, code)).toEqual([]);
  });
});
