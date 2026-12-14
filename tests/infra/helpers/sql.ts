/**
 * Static helpers for the migration RLS guard (D-25).
 * Limits: hand-written DDL only. Dynamic SQL (DO blocks, EXECUTE) and
 * `create table ... as` are not understood and are therefore not checked.
 */

const DOLLAR_TAG = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/;

/**
 * Removes `--` and block comments, the content of single-quoted literals and of
 * dollar-quoted bodies (delimiters are kept), lowercases and collapses whitespace.
 * Double-quoted identifiers are preserved.
 */
export function stripSqlNoise(sql: string): string {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i] as string;
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
      out += " ";
    } else if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
      out += " ";
    } else if (ch === "'") {
      i++;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") i += 2;
        else if (sql[i] === "'") break;
        else i++;
      }
      i++;
      out += "''";
    } else if (ch === '"') {
      const end = sql.indexOf('"', i + 1);
      const stop = end === -1 ? sql.length : end + 1;
      out += sql.slice(i, stop);
      i = stop;
    } else if (ch === "$" && DOLLAR_TAG.test(sql.slice(i))) {
      const tag = (DOLLAR_TAG.exec(sql.slice(i)) as RegExpExecArray)[0];
      const end = sql.indexOf(tag, i + tag.length);
      out += tag + tag;
      i = end === -1 ? sql.length : end + tag.length;
    } else {
      out += ch;
      i++;
    }
  }
  return out.toLowerCase().replace(/\s+/g, " ").trim();
}

const IDENT = String.raw`(?:"[^"]+"|[a-z_][a-z0-9_$]*)`;
const QUALIFIED = String.raw`${IDENT}(?:\s*\.\s*${IDENT})?`;

const CREATE_TABLE = new RegExp(
  String.raw`\bcreate (?:(?:global|local) )?(temp|temporary )?(?:unlogged )?table (?:if not exists )?(${QUALIFIED})`,
  "g",
);
const ENABLE_RLS = new RegExp(
  String.raw`\balter table (?:if exists )?(?:only )?(${QUALIFIED}) (?:\*\s*)?enable row level security`,
  "g",
);

/** Returns the table name when it lives in `public` (explicitly or by default), else null. */
function publicTableName(qualified: string): string | null {
  const parts = qualified.split(/\s*\.\s*/).map((part) => part.replace(/"/g, ""));
  if (parts.length === 1) return parts[0] as string;
  return parts[0] === "public" ? (parts[1] as string) : null;
}

/** Names of public tables created in `sql` that never get `enable row level security`. */
export function findPublicTablesWithoutRls(sql: string): string[] {
  const clean = stripSqlNoise(sql);
  const created: string[] = [];
  for (const match of clean.matchAll(CREATE_TABLE)) {
    if (match[1]) continue; // temporary table
    const name = publicTableName(match[2] as string);
    if (name) created.push(name);
  }
  const secured = new Set<string>();
  for (const match of clean.matchAll(ENABLE_RLS)) {
    const name = publicTableName(match[1] as string);
    if (name) secured.add(name);
  }
  return created.filter((name) => !secured.has(name));
}

const POLICY_HEAD = new RegExp(String.raw`^create policy (${IDENT}) on (${QUALIFIED})`);

/** Policies (as "<policy> on <table>") whose own statement reads the table they protect (recursion). */
export function findRecursivePolicies(sql: string): string[] {
  const found: string[] = [];
  for (const statement of stripSqlNoise(sql).split(";")) {
    const head = POLICY_HEAD.exec(statement.trim());
    if (!head) continue;
    const table = (head[2] as string).split(/\s*\.\s*/).pop()?.replace(/"/g, "") as string;
    const reads = new RegExp(String.raw`\b(?:from|join)\s+(?:"?public"?\s*\.\s*)?"?${table}"?(?![\w.])`);
    if (reads.test(statement.slice(head[0].length))) found.push(`${head[1]} on ${table}`);
  }
  return found;
}

/** Statements that grant anything on (or by default in) app_private, which must stay ungranted (D-25). */
export function findAppPrivateGrants(sql: string): string[] {
  return stripSqlNoise(sql)
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => {
      const grants = /^grant\b/.test(statement) || (/^alter default privileges\b/.test(statement) && /\bgrant\b/.test(statement));
      return grants && statement.includes("app_private");
    });
}
