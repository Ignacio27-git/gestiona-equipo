import { err, type Result } from "@/domain/shared/result";

import type { Viewer } from "./viewer";

export type AdminIssueField =
  | "email"
  | "displayName"
  | "password"
  | "name"
  | "kitName"
  | "format"
  | "userId"
  | "teamId"
  // The two pasted RFAF links of the onboarding feature (plain literals: access never imports the importer).
  | "calendarUrl"
  | "teamUrl";

export interface AdminIssue {
  readonly field: AdminIssueField;
  readonly code: "required" | "invalid" | "too-short" | "too-long" | "duplicate";
  readonly min?: number;
  readonly max?: number;
}

/** Every way an admin action can fail. None of them carries text from the backend (CA-11). */
export type AdminFailure =
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "invalid"; readonly issues: readonly AdminIssue[] }
  | { readonly kind: "not-found" }
  | { readonly kind: "protected"; readonly reason: "self" | "admin" }
  | { readonly kind: "unavailable" };

export type AdminResult<T> = Result<T, AdminFailure>;

/**
 * Runs an admin action only for a signed-in club admin. Anyone else is refused
 * before `body` runs, so no port is touched (CA-1). A thrown error becomes
 * `unavailable` and its message is dropped, so secrets cannot leak (CA-11). A feature may add its own
 * failure type `F` for results it returns itself from `body`.
 */
export async function asAdmin<T, F = never>(
  viewer: Viewer | null,
  body: () => Promise<Result<T, AdminFailure | F>>,
): Promise<Result<T, AdminFailure | F>> {
  if (viewer === null) return err({ kind: "unauthenticated" });
  if (!viewer.isClubAdmin) return err({ kind: "forbidden" });
  try {
    return await body();
  } catch {
    return err({ kind: "unavailable" });
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids come from forms, so they are checked before any lookup. */
export function parseUuid(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value.trim()) ? value.trim().toLowerCase() : null;
}

export function invalid(...issues: AdminIssue[]): AdminResult<never> {
  return err({ kind: "invalid", issues });
}
