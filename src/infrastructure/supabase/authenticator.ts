import "server-only";

import type { Authenticator } from "@/application/access/ports";
import { err, ok } from "@/domain/shared/result";

interface AuthFailure {
  status?: number;
  code?: string;
}

/** The slice of the session client the authenticator needs. */
export interface AuthenticatorClient {
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<{ error: AuthFailure | null }>;
    signOut(options: { scope: "local" }): Promise<{ error: AuthFailure | null }>;
  };
}

const CLIENT_ERROR_FLOOR = 400;
const SERVER_ERROR_FLOOR = 500;

export function createAuthenticator(client: AuthenticatorClient): Authenticator {
  return {
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) return ok(undefined);
      // 4xx (wrong password, unknown email, banned, rate limited) all look the same to the caller.
      const status = error.status ?? 0;
      if (status >= CLIENT_ERROR_FLOOR && status < SERVER_ERROR_FLOOR) return err("invalid-credentials");
      throw new Error("Auth service unavailable");
    },
    async signOut() {
      // Local scope: signing out here must not log the coach out of their other devices.
      await client.auth.signOut({ scope: "local" });
    },
  };
}
