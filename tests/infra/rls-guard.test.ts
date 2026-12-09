// @vitest-environment node
import { describe, expect, test } from "vitest";

import { findPublicTablesWithoutRls, stripSqlNoise } from "./helpers/sql";

describe("findPublicTablesWithoutRls", () => {
  test("flags a public table created without enabling RLS", () => {
    expect(findPublicTablesWithoutRls("create table public.players (id uuid primary key);")).toEqual([
      "players",
    ]);
  });

  test("flags an unqualified table (public by default)", () => {
    expect(findPublicTablesWithoutRls("create table players (id uuid);")).toEqual(["players"]);
  });

  test("passes when RLS is enabled in the same file", () => {
    const sql = `
      create table public.players (id uuid primary key);
      alter table public.players enable row level security;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual([]);
  });

  test("reports only the table that lacks RLS when several are created", () => {
    const sql = `
      create table public.players (id uuid);
      create table public.matches (id uuid);
      alter table public.players enable row level security;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual(["matches"]);
  });

  test("does not require RLS for tables outside public", () => {
    expect(findPublicTablesWithoutRls("create table app_private.audit (id int);")).toEqual([]);
  });

  test("is case-insensitive and handles quoted and qualified names", () => {
    const sql = `
      CREATE TABLE IF NOT EXISTS "public"."Players" (id uuid);
      ALTER TABLE public."Players" ENABLE ROW LEVEL SECURITY;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual([]);
    expect(findPublicTablesWithoutRls('CREATE TABLE "Players" (id uuid);')).toEqual(["players"]);
  });

  test("accepts if exists / only variants of alter table", () => {
    const sql = `
      create table if not exists public.teams (id uuid);
      alter table if exists only public.teams enable row level security;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual([]);
  });

  test("skips temporary and unlogged-temp tables", () => {
    expect(findPublicTablesWithoutRls("create temp table scratch (id int);")).toEqual([]);
    expect(findPublicTablesWithoutRls("create temporary table scratch (id int);")).toEqual([]);
    expect(findPublicTablesWithoutRls("create unlogged table cache (id int);")).toEqual(["cache"]);
  });

  test("ignores statements inside comments", () => {
    const sql = `
      -- create table public.ghost (id int);
      /* create table public.phantom (id int); */
      select 1;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual([]);
  });

  test("a commented-out enable does not satisfy the guard", () => {
    const sql = `
      create table public.players (id uuid);
      -- alter table public.players enable row level security;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual(["players"]);
  });

  test("ignores dollar-quoted function bodies", () => {
    const sql = `
      create function app_private.noop() returns void language plpgsql as $body$
      begin
        create table public.in_body (id int);
      end;
      $body$;
    `;
    expect(findPublicTablesWithoutRls(sql)).toEqual([]);
  });
});

describe("stripSqlNoise", () => {
  test("removes comments, dollar-quoted bodies and string literals, then lowercases", () => {
    const sql = "SELECT 'Create Table x' -- note\n, $$ body $$ /* c */ FROM T";
    expect(stripSqlNoise(sql)).toBe("select '' , $$$$ from t");
  });
});
