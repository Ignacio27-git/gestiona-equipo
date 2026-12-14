import { redirect } from "next/navigation";

import type { AdminFailure } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { Viewer } from "@/application/access/viewer";
import { currentViewer } from "@/composition";
import type { Result } from "@/domain/shared/result";

/**
 * Every admin page and layout calls this: layouts do not re-render on client navigation, so a layout check
 * alone would not protect the pages under it. The Proxy only redirects optimistically (AS-4); the use cases
 * behind every read and action check again.
 */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await currentViewer();
  if (viewer === null) redirect(SESSION_EXPIRED_LOGIN);
  if (!viewer.isClubAdmin) redirect("/equipos");
  return viewer;
}

/** A use case that answers "no session" or "not an admin" means the visitor does not belong here. */
export function redirectIfRefused<T>(result: Result<T, AdminFailure>): Result<T, AdminFailure> {
  if (!result.ok && result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  if (!result.ok && result.error.kind === "forbidden") redirect("/equipos");
  return result;
}
