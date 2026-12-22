import "server-only";

import { cookies } from "next/headers";

import type { Viewer } from "@/application/access/viewer";
import { familyCalendar, type FamilyCalendarView } from "@/application/family/family-calendar";
import {
  createFamilyLink,
  deactivateFamilyLink,
  familyLinkStatus,
  regenerateFamilyLink,
} from "@/application/family/family-link";
import type { FamilyLinkDeps } from "@/application/family/ports";
import { createFamilyTokens } from "@/infrastructure/crypto/family-tokens";
import { createAnonClient } from "@/infrastructure/supabase/anon-client";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createFamilyCalendarSource } from "@/infrastructure/supabase/family-calendar-source";
import { createFamilyLinkStore } from "@/infrastructure/supabase/family-link-store";
import { createSessionClient } from "@/infrastructure/supabase/server-client";
import { createTeamStore } from "@/infrastructure/supabase/team-store";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

export type { FamilyCalendarView };

interface FamilyRequest {
  readonly viewer: Viewer | null;
  readonly deps: FamilyLinkDeps;
}

/**
 * What a coach-side family action needs for this request: one session client, so RLS decides who may read and
 * write the link, plus the real token issuer. No service role or secret key is involved (FL-3).
 */
async function familyRequest(): Promise<FamilyRequest> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  const viewer = await createViewerSource(client).current();
  return { viewer, deps: { team: createTeamStore(client), links: createFamilyLinkStore(client), tokens: createFamilyTokens() } };
}

export async function familyLinkStatusFor(teamId: unknown) {
  const { viewer, deps } = await familyRequest();
  return familyLinkStatus(deps, viewer, teamId);
}

export async function createFamilyLinkAs(teamId: unknown) {
  const { viewer, deps } = await familyRequest();
  return createFamilyLink(deps, viewer, teamId);
}

export async function regenerateFamilyLinkAs(teamId: unknown, confirmed: boolean) {
  const { viewer, deps } = await familyRequest();
  return regenerateFamilyLink(deps, viewer, teamId, confirmed);
}

export async function deactivateFamilyLinkAs(teamId: unknown, confirmed: boolean) {
  const { viewer, deps } = await familyRequest();
  return deactivateFamilyLink(deps, viewer, teamId, confirmed);
}

/**
 * The public calendar behind a family link. It never calls `cookies()`: a family visitor has no session, so the
 * cookieless anon client is the only one used (FC-1) and nothing here reads the visitor's request. `null` covers
 * every case that must answer the same 404: malformed, unknown, rotated or deleted token.
 */
export async function familyCalendarFor(token: unknown): Promise<FamilyCalendarView | null> {
  const tokens = createFamilyTokens();
  const source = createFamilyCalendarSource(createAnonClient(readSupabaseEnv()));
  return familyCalendar({ source, tokens }, token, Date.now());
}
