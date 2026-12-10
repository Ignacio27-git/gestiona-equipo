import "server-only";

import type { ViewerSource } from "@/application/access/ports";

/** The slice of the session client the viewer needs. */
export interface ViewerClient {
  auth: {
    getUser(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  };
  rpc(fn: "is_club_admin"): PromiseLike<{ data: unknown; error: unknown }>;
}

/**
 * Resolves the viewer with getUser() (a server round trip that also sees bans),
 * never getSession(). The admin flag comes from the caller's own
 * `public.is_club_admin()`; a failed check means "not admin" (fail closed).
 */
export function createViewerSource(client: ViewerClient): ViewerSource {
  return {
    async current() {
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) return null;
      const admin = await client.rpc("is_club_admin");
      return { userId: data.user.id, isClubAdmin: !admin.error && admin.data === true };
    },
  };
}
