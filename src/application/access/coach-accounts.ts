import { err, ok } from "@/domain/shared/result";
import { NAME_MAX_LENGTH, trimmedOrNull } from "@/domain/shared/text-fields";

import type { CoachAccount, CoachAccounts } from "./admin-ports";
import { asAdmin, invalid, parseUuid, type AdminIssue, type AdminResult } from "./admin-guard";
import { validatePassword } from "./password-policy";
import type { Viewer } from "./viewer";

export interface CoachAccountsDeps {
  readonly accounts: CoachAccounts;
}

const MAX_EMAIL_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const byName = (a: CoachAccount, b: CoachAccount) => a.displayName.localeCompare(b.displayName, "es");

export function listCoaches(deps: CoachAccountsDeps, viewer: Viewer | null): Promise<AdminResult<CoachAccount[]>> {
  return asAdmin(viewer, async () => ok((await deps.accounts.list()).sort(byName)));
}

export function createCoach(
  deps: CoachAccountsDeps,
  viewer: Viewer | null,
  input: { email: unknown; displayName: unknown; password: unknown },
): Promise<AdminResult<CoachAccount>> {
  return asAdmin(viewer, async () => {
    const issues: AdminIssue[] = [];

    const rawEmail = trimmedOrNull(input.email)?.toLowerCase() ?? null;
    const email = rawEmail !== null && rawEmail.length <= MAX_EMAIL_LENGTH && EMAIL_SHAPE.test(rawEmail) ? rawEmail : null;
    if (email === null) issues.push({ field: "email", code: "invalid" });

    const displayName = trimmedOrNull(input.displayName);
    if (displayName === null) issues.push({ field: "displayName", code: "required" });
    else if (displayName.length > NAME_MAX_LENGTH) issues.push({ field: "displayName", code: "too-long", max: NAME_MAX_LENGTH });

    const password = validatePassword(input.password);
    if (!password.ok) {
      issues.push(
        password.error.code === "required"
          ? { field: "password", code: "required" }
          : { field: "password", code: "too-short", min: password.error.min },
      );
    }

    if (issues.length > 0 || email === null || displayName === null || !password.ok) return invalid(...issues);

    const created = await deps.accounts.create({ email, displayName, password: password.value });
    return created.ok ? ok(created.value) : invalid({ field: "email", code: "duplicate" });
  });
}

export function resetCoachPassword(
  deps: CoachAccountsDeps,
  viewer: Viewer | null,
  input: { userId: unknown; password: unknown },
): Promise<AdminResult<void>> {
  return asAdmin(viewer, async () => {
    const userId = parseUuid(input.userId);
    const password = validatePassword(input.password);
    const issues: AdminIssue[] = [];
    if (userId === null) issues.push({ field: "userId", code: "invalid" });
    if (!password.ok) {
      issues.push(
        password.error.code === "required"
          ? { field: "password", code: "required" }
          : { field: "password", code: "too-short", min: password.error.min },
      );
    }
    if (issues.length > 0 || userId === null || !password.ok) return invalid(...issues);

    const target = await deps.accounts.get(userId);
    if (target === null) return err({ kind: "not-found" });
    // Resetting an admin's password would let one admin take over another admin's account.
    if (target.isAdmin) return err({ kind: "protected", reason: "admin" });

    await deps.accounts.setPassword(userId, password.value);
    return ok(undefined);
  });
}

export function deactivateCoach(
  deps: CoachAccountsDeps,
  viewer: Viewer | null,
  input: { userId: unknown },
): Promise<AdminResult<void>> {
  return asAdmin(viewer, async () => {
    const userId = parseUuid(input.userId);
    if (userId === null) return invalid({ field: "userId", code: "invalid" });
    if (userId === viewer?.userId.toLowerCase()) return err({ kind: "protected", reason: "self" });

    const target = await deps.accounts.get(userId);
    if (target === null) return err({ kind: "not-found" });
    if (target.isAdmin) return err({ kind: "protected", reason: "admin" });

    await deps.accounts.setActive(userId, false);
    return ok(undefined);
  });
}

export function reactivateCoach(
  deps: CoachAccountsDeps,
  viewer: Viewer | null,
  input: { userId: unknown },
): Promise<AdminResult<void>> {
  return asAdmin(viewer, async () => {
    const userId = parseUuid(input.userId);
    if (userId === null) return invalid({ field: "userId", code: "invalid" });

    const target = await deps.accounts.get(userId);
    if (target === null) return err({ kind: "not-found" });

    await deps.accounts.setActive(userId, true);
    return ok(undefined);
  });
}
