import { grantClubAdmin } from "./admin-bootstrap";
import { ADMIN_ACCOUNT, adminClient, COACH_WITH_TEAM, COACH_WITHOUT_TEAM, ensureCoach, ensureTeamFor } from "./accounts";
import { resolveE2eTarget } from "./e2e-target";

/** Seeds fictitious accounts in the local Supabase stack. A remote target (smoke) never touches Supabase. */
export default async function globalSetup(): Promise<void> {
  if (resolveE2eTarget(process.env).remote) return;

  const admin = adminClient();
  await ensureTeamFor(admin, await ensureCoach(admin, COACH_WITH_TEAM));
  await ensureCoach(admin, COACH_WITHOUT_TEAM);
  // The admin is created like any account and then promoted with the documented bootstrap SQL.
  grantClubAdmin(await ensureCoach(admin, ADMIN_ACCOUNT));
}
