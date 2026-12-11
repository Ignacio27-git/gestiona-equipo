import { notFound, redirect } from "next/navigation";

import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { TeamFailure } from "@/application/team/ports";
import type { Result } from "@/domain/shared/result";

/**
 * A team page's read: no session sends the visitor to login, a team the viewer cannot see is a 404 (the
 * same answer as a missing one, so ids cannot be enumerated). Anything else is left for the page to show.
 */
export function exitIfRefused<T, F extends { readonly kind: string } = never>(result: Result<T, TeamFailure | F>): Result<T, TeamFailure | F> {
  if (!result.ok && result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  if (!result.ok && result.error.kind === "not-found") notFound();
  return result;
}
