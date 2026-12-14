import "server-only";

import { cookies } from "next/headers";

import type { Authenticator, TeamDirectory, ViewerSource } from "@/application/access/ports";
import { createAuthenticator } from "@/infrastructure/supabase/authenticator";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createSessionClient } from "@/infrastructure/supabase/server-client";
import { createTeamDirectory } from "@/infrastructure/supabase/team-directory";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

export interface RequestAccess {
  viewers: ViewerSource;
  directory: TeamDirectory;
  authenticator: Authenticator;
}

/** Adapters for the current request: one session client built from its cookies, running as the signed-in user. */
export async function createRequestAccess(): Promise<RequestAccess> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  return {
    viewers: createViewerSource(client),
    directory: createTeamDirectory(client),
    authenticator: createAuthenticator(client),
  };
}
