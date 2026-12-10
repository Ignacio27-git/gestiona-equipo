import { adminClient, COACH_WITH_TEAM, COACH_WITHOUT_TEAM, ensureCoach, ensureTeamFor } from "./accounts";
import { resolveE2eTarget } from "./e2e-target";

/** Seeds fictitious accounts in the local Supabase stack. A remote target (smoke) never touches Supabase. */
export default async function globalSetup(): Promise<void> {
  if (resolveE2eTarget(process.env).remote) return;

  const admin = adminClient();
  await ensureTeamFor(admin, await ensureCoach(admin, COACH_WITH_TEAM));
  await ensureCoach(admin, COACH_WITHOUT_TEAM);
}
