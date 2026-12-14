import type { Result } from "@/domain/shared/result";

import type { TeamSummary } from "./team-summary";
import type { Viewer } from "./viewer";

/** Resolves who is making the current request; `null` means nobody is signed in. */
export interface ViewerSource {
  current(): Promise<Viewer | null>;
}

/** Teams the signed-in user can read; the adapter runs under that user's session, so RLS applies. */
export interface TeamDirectory {
  /** Teams where `userId` holds a membership (an admin's RLS would otherwise return every team). */
  listMine(userId: string): Promise<TeamSummary[]>;
}

export type SignInError = "invalid-credentials";

/** Email and password sign-in. Failures never say whether the account exists (AS-9). */
export interface Authenticator {
  signIn(email: string, password: string): Promise<Result<void, SignInError>>;
  signOut(): Promise<void>;
}
