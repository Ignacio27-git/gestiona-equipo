// @vitest-environment node
import { ESLint } from "eslint";
import { beforeAll, describe, expect, test } from "vitest";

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

// The first lint cold-starts type-aware linting (tens of seconds under a full parallel run). Pay it once here, with
// its own budget, so no single test inherits it and hits the 30 s test timeout.
beforeAll(() => eslint.lintText("export {};", { filePath: "src/domain/warm-up.ts" }), 120_000);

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
  {
    name: "app cannot import supabase SDKs",
    filePath: "src/app/x.tsx",
    code: 'import { createServerClient } from "@supabase/ssr";\nexport const v = createServerClient;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Storage SDKs belong to src/infrastructure.",
  },
  {
    name: "proxy cannot import infrastructure",
    filePath: "src/proxy.ts",
    code: 'import { y } from "@/infrastructure/supabase/proxy-session";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Composition goes through application, not adapters.",
  },
  {
    name: "proxy cannot import supabase SDKs",
    filePath: "src/proxy.ts",
    code: 'import { createServerClient } from "@supabase/ssr";\nexport const v = createServerClient;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Storage SDKs belong to src/infrastructure.",
  },
  {
    name: "composition cannot import the app layer",
    filePath: "src/composition/x.ts",
    code: 'import { y } from "@/app/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Composition must not depend on the UI layer.",
  },
  {
    name: "composition cannot import react",
    filePath: "src/composition/x.ts",
    code: 'import React from "react";\nexport const v = React;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "composition cannot import supabase SDKs directly",
    filePath: "src/composition/x.ts",
    code: 'import { createServerClient } from "@supabase/ssr";\nexport const v = createServerClient;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Storage SDKs belong to src/infrastructure.",
  },
  {
    name: "composition cannot deep-import the rfaf adapter internals",
    filePath: "src/composition/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf/client";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "application cannot import composition",
    filePath: "src/application/access/x.ts",
    code: 'import { y } from "@/composition";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Only the app layer and the proxy reach composition.",
  },
  {
    name: "domain cannot import composition",
    filePath: "src/domain/x.ts",
    code: 'import { y } from "@/composition";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
  },
  {
    name: "infrastructure cannot import composition",
    filePath: "src/infrastructure/supabase/x.ts",
    code: 'import { y } from "@/composition/session";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Only the app layer and the proxy reach composition.",
  },
  {
    name: "infrastructure cannot call getSession for trust",
    filePath: "src/infrastructure/supabase/x.ts",
    code: "export const v = (client: { auth: { getSession(): unknown } }) => client.auth.getSession();\n",
    expectedRule: SYNTAX_RULE,
    expectedMessage: "getSession()",
  },
  {
    name: "app cannot call getSession",
    filePath: "src/app/x.tsx",
    code: "export const v = (client: { auth: { getSession(): unknown } }) => client.auth.getSession();\n",
    expectedRule: SYNTAX_RULE,
    expectedMessage: "getSession()",
  },
  {
    name: "proxy cannot call getSession",
    filePath: "src/proxy.ts",
    code: "export const v = (client: { auth: { getSession(): unknown } }) => client.auth.getSession();\n",
    expectedRule: SYNTAX_RULE,
    expectedMessage: "getSession()",
  },
  {
    name: "domain keeps the clock rule and also bans getSession",
    filePath: "src/domain/x.ts",
    code: "export const v = (client: { auth: { getSession(): unknown } }) => client.auth.getSession();\n",
    expectedRule: SYNTAX_RULE,
    expectedMessage: "getSession()",
  },
  {
    name: "app cannot deep-import the pdf adapter internals",
    filePath: "src/app/x.tsx",
    code: 'import { y } from "@/infrastructure/pdf/render-minutes-report";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Composition goes through application, not adapters.",
  },
  {
    name: "app cannot import any other adapter next to the pdf one",
    filePath: "src/app/x.tsx",
    code: 'import { y } from "@/infrastructure/supabase/server-client";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Composition goes through application, not adapters.",
  },
  {
    name: "app cannot import a sibling that only starts with pdf",
    filePath: "src/app/x.tsx",
    code: 'import { y } from "@/infrastructure/pdf-extra";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Composition goes through application, not adapters.",
  },
  {
    name: "app cannot import jspdf",
    filePath: "src/app/x.tsx",
    code: 'import { jsPDF } from "jspdf";\nexport const v = jsPDF;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "jsPDF belongs to src/infrastructure/pdf",
  },
  {
    name: "app cannot import jspdf-autotable",
    filePath: "src/app/x.tsx",
    code: 'import { autoTable } from "jspdf-autotable";\nexport const v = autoTable;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "jsPDF belongs to src/infrastructure/pdf",
  },
  {
    name: "application cannot import the pdf adapter",
    filePath: "src/application/match/x.ts",
    code: 'import { y } from "@/infrastructure/pdf";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application reaches adapters through ports.",
  },
  {
    name: "domain cannot import the pdf adapter",
    filePath: "src/domain/match/x.ts",
    code: 'import { y } from "@/infrastructure/pdf";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "The domain depends on nothing else.",
  },
  {
    name: "application cannot import jspdf",
    filePath: "src/application/match/x.ts",
    code: 'import { jsPDF } from "jspdf";\nexport const v = jsPDF;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "jsPDF belongs to src/infrastructure/pdf",
  },
  {
    name: "another adapter cannot import jspdf",
    filePath: "src/infrastructure/supabase/x.ts",
    code: 'import { jsPDF } from "jspdf";\nexport const v = jsPDF;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "jsPDF belongs to src/infrastructure/pdf",
  },
  {
    name: "composition cannot import jspdf",
    filePath: "src/composition/x.ts",
    code: 'import { jsPDF } from "jspdf";\nexport const v = jsPDF;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "jsPDF belongs to src/infrastructure/pdf",
  },
  {
    name: "the pdf adapter cannot load jspdf statically",
    filePath: "src/infrastructure/pdf/x.ts",
    code: 'import { jsPDF } from "jspdf";\nexport const v = jsPDF;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "on demand with import()",
  },
  {
    name: "the pdf adapter cannot load jspdf-autotable statically",
    filePath: "src/infrastructure/pdf/x.ts",
    code: 'import { autoTable } from "jspdf-autotable";\nexport const v = autoTable;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "on demand with import()",
  },
  {
    name: "the pdf adapter keeps the infrastructure rules",
    filePath: "src/infrastructure/pdf/x.ts",
    code: 'import { y } from "@/app/y";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Infrastructure must not depend on the UI layer.",
  },
  {
    name: "access cannot import the importer",
    filePath: "src/application/access/x.ts",
    code: 'import { y } from "@/application/importer/team-importer";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Access does not depend on the importer.",
  },
  {
    name: "access tests cannot import the importer",
    filePath: "src/application/access/x.test.ts",
    code: 'import { y } from "@/application/importer/team-onboarding";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Access does not depend on the importer.",
  },
  {
    name: "access still cannot import infrastructure",
    filePath: "src/application/access/x.ts",
    code: 'import { y } from "@/infrastructure/rfaf";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application reaches adapters through ports.",
  },
  {
    name: "access tests still cannot import adapters other than the in-memory one",
    filePath: "src/application/access/x.test.ts",
    code: 'import { y } from "@/infrastructure/supabase/x";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application tests may only use the in-memory adapter.",
  },
  {
    name: "the import use case cannot reach the supabase adapters",
    filePath: "src/application/importer/team-import.ts",
    code: 'import { y } from "@/infrastructure/supabase/team-import-store";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Application reaches adapters through ports.",
  },
  {
    name: "the import use case cannot reach composition",
    filePath: "src/application/importer/team-import.ts",
    code: 'import { y } from "@/composition/admin";\nexport const v = y;\n',
    expectedRule: IMPORT_RULE,
    expectedMessage: "Only the app layer and the proxy reach composition.",
  },
];

const allowed: Case[] = [
  {
    name: "the supabase import stores can import the importer ports and errors",
    filePath: "src/infrastructure/supabase/team-source-store.ts",
    code: [
      'import { SourceAlreadyRegistered } from "@/application/importer/source-registration";',
      'import type { TeamSourceStore } from "@/application/importer/team-importer";',
      "export const v: TeamSourceStore | typeof SourceAlreadyRegistered | null = null;",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "the admin team actions can import composition",
    filePath: "src/app/admin/equipos/[teamId]/actions.ts",
    code: 'import { y } from "@/composition";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "the importer can import access",
    filePath: "src/application/importer/x.ts",
    code: 'import { y } from "@/application/access/admin-guard";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "access tests can still import the in-memory adapter",
    filePath: "src/application/access/x.test.ts",
    code: 'import { y } from "@/infrastructure/memory/x";\nexport const v = y;\n',
    expectedRule: null,
  },
  {
    name: "access can import its own siblings",
    filePath: "src/application/access/x.ts",
    code: 'import { y } from "@/application/access/y";\nexport const v = y;\n',
    expectedRule: null,
  },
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
  {
    name: "app can import composition",
    filePath: "src/app/entrar/actions.ts",
    code: 'import { signIn } from "@/composition";\nexport const v = signIn;\n',
    expectedRule: null,
  },
  {
    name: "proxy can import composition and next/server",
    filePath: "src/proxy.ts",
    code: [
      'import { NextResponse } from "next/server";',
      'import { refreshSession } from "@/composition/proxy";',
      "export const v = [NextResponse, refreshSession];",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "composition can wire infrastructure, application, domain and next/headers",
    filePath: "src/composition/session.ts",
    code: [
      'import "server-only";',
      'import { cookies } from "next/headers";',
      'import { listMyTeams } from "@/application/access/list-my-teams";',
      'import { createServerSupabase } from "@/infrastructure/supabase/server-client";',
      'import type { MatchFormat } from "@/domain/team";',
      "export const v = [cookies, listMyTeams, createServerSupabase];",
      "export type F = MatchFormat;",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "infrastructure/supabase can import the supabase SDKs and next/headers",
    filePath: "src/infrastructure/supabase/server-client.ts",
    code: [
      'import { createServerClient } from "@supabase/ssr";',
      'import { cookies } from "next/headers";',
      "export const v = [createServerClient, cookies];",
      "",
    ].join("\n"),
    expectedRule: null,
  },
  {
    name: "supabase getClaims and getUser are allowed",
    filePath: "src/infrastructure/supabase/viewer.ts",
    code: "export const v = (client: { auth: { getClaims(): unknown; getUser(): unknown } }) => [client.auth.getClaims(), client.auth.getUser()];\n",
    expectedRule: null,
  },
  {
    name: "app can import the pdf adapter public entry",
    filePath: "src/app/x.tsx",
    code: 'import { renderMinutesReportPdf } from "@/infrastructure/pdf";\nexport const v = renderMinutesReportPdf;\n',
    expectedRule: null,
  },
  {
    name: "the pdf adapter can only name jspdf types and load it with import()",
    filePath: "src/infrastructure/pdf/x.ts",
    code: [
      'import type { jsPDF } from "jspdf";',
      "export const load = async (): Promise<typeof jsPDF> => (await import(\"jspdf\")).jsPDF;",
      "",
    ].join("\n"),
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
