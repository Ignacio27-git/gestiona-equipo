import "server-only";

/**
 * The few query-builder calls the squad adapters make. Narrowing keeps the generated client types out of
 * the rest of the code (like the other adapters); tests satisfy it with a recording fake.
 */
export type Reply = PromiseLike<{ data: unknown; error: { code?: string } | null }>;

export interface Query extends Reply {
  select(columns: string): Query;
  insert(values: Record<string, unknown>): Query;
  update(values: Record<string, unknown>): Query;
  delete(): Query;
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  not(column: string, operator: "is", value: null): Query;
  order(column: string, options: { ascending: boolean }): Query;
  maybeSingle(): Reply;
}

export interface QueryClient {
  from(table: string): Query;
  rpc(fn: string, args: Record<string, unknown>): Reply;
}

export function rowsOf(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data)
    ? data.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    : [];
}

export const UNIQUE_VIOLATION = "23505";

/** SQLSTATE the claim functions and `append_match_event` raise when the caller's claim token is no longer current. */
export const CLAIM_LOST = "GE409";
