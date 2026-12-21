import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import { projectMatch, type MatchId } from "@/domain/match";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok } from "@/domain/shared/result";

import { activeMatch } from "./active-match";
import type { LiveFailure, LiveMatchDeps, LiveResult } from "./live-ports";
import { isMatchOver } from "./live-view";

/**
 * The claim token a device sends with every write (MRC-5): the server accepts an append only while this device holds
 * the match at exactly this epoch.
 */
export interface RecordingFence {
  readonly deviceId: string;
  readonly epoch: number;
}

/** What the server answers to a claim (MRC-2): granted with the epoch, or held by another device with its times. */
export type ClaimResponse =
  | { readonly status: "granted"; readonly epoch: number }
  | { readonly status: "held-by-other"; readonly epoch: number; readonly claimedAt: string | null; readonly syncedAt: string | null };

/**
 * Thrown by an adapter when the server refuses a write because the caller's claim token is no longer the current one
 * (SQLSTATE GE409): a takeover, a release, or a write without a token to a claimed match. The use cases turn it into
 * the typed `claim-lost` failure.
 */
export class RecordingClaimLostError extends Error {
  constructor() {
    super("The recording claim is not held by this device");
    this.name = "RecordingClaimLostError";
  }
}

/**
 * The server side of the recording claim, under the caller's session (RLS decides who may touch the match). A stale
 * epoch or a non-holder throws {@link RecordingClaimLostError}; any other failure throws a plain error.
 */
export interface RecordingClaimStore {
  claim(matchId: MatchId, deviceId: string): Promise<ClaimResponse>;
  takeOver(matchId: MatchId, deviceId: string, expectedEpoch: number): Promise<{ readonly epoch: number }>;
  release(matchId: MatchId, deviceId: string, epoch: number): Promise<void>;
}

export type ClaimDeps = LiveMatchDeps & { readonly claims: RecordingClaimStore };

interface ClaimInput {
  readonly teamId: unknown;
  readonly matchId: unknown;
  readonly deviceId: unknown;
}

const NOT_FOUND = err({ kind: "not-found" as const });
const CLAIM_LOST = err({ kind: "claim-lost" as const });

function invalid(issue: FieldError) {
  return err({ kind: "invalid" as const, issues: [issue] });
}

/** Runs `body` and answers `claim-lost` when the store refuses the claim token; other errors keep propagating. */
async function lostAsFailure<T>(body: () => Promise<LiveResult<T>>): Promise<LiveResult<T>> {
  try {
    return await body();
  } catch (error) {
    if (error instanceof RecordingClaimLostError) return CLAIM_LOST;
    throw error;
  }
}

/** Opening /directo online (MRC-2): takes the claim for this device unless another device holds it. */
export function claimRecording(deps: ClaimDeps, viewer: Viewer | null, input: ClaimInput): Promise<LiveResult<ClaimResponse>> {
  return asTeamMember<ClaimResponse, LiveFailure>(deps, viewer, input.teamId, async (team) => {
    const match = await activeMatch(deps, team.id, input.matchId);
    if (match === null) return NOT_FOUND;
    const deviceId = parseUuid(input.deviceId);
    if (deviceId === null) return invalid({ field: "deviceId", code: "required" });
    return ok(await deps.claims.claim(match.id, deviceId));
  });
}

/** A confirmed takeover (MRC-4): only valid while the epoch the coach saw is still the current one. */
export function takeOverRecording(
  deps: ClaimDeps,
  viewer: Viewer | null,
  input: ClaimInput & { readonly expectedEpoch: unknown },
): Promise<LiveResult<{ readonly epoch: number }>> {
  return asTeamMember<{ readonly epoch: number }, LiveFailure>(deps, viewer, input.teamId, (team) =>
    lostAsFailure(async () => {
      const match = await activeMatch(deps, team.id, input.matchId);
      if (match === null) return NOT_FOUND;
      const deviceId = parseUuid(input.deviceId);
      if (deviceId === null) return invalid({ field: "deviceId", code: "required" });
      const epoch = input.expectedEpoch;
      if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 0) return invalid({ field: "epoch", code: "not-integer" });
      return ok(await deps.claims.takeOver(match.id, deviceId, epoch));
    }),
  );
}

/**
 * Automatic release (MRC-7): the holder gives the match up once it has ended and everything is uploaded. The server
 * only checks the fence, so the "has ended" check is here: the log is folded with the match's frozen format.
 * An archived match can still be released (it may have been archived before its last upload).
 */
export function releaseRecording(
  deps: ClaimDeps,
  viewer: Viewer | null,
  input: ClaimInput & { readonly epoch: unknown },
): Promise<LiveResult<{ readonly released: true }>> {
  return asTeamMember<{ readonly released: true }, LiveFailure>(deps, viewer, input.teamId, (team) =>
    lostAsFailure(async () => {
      const matchId = parseUuid(input.matchId);
      const stored = matchId === null ? null : await deps.matches.find(team.id, matchId);
      if (stored === null) return NOT_FOUND;
      const deviceId = parseUuid(input.deviceId);
      if (deviceId === null) return invalid({ field: "deviceId", code: "required" });
      const epoch = input.epoch;
      if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 0) return invalid({ field: "epoch", code: "not-integer" });

      const { match } = stored;
      const log = await deps.events.list(match.id);
      const projected = projectMatch(log, match.format, log.reduce((latest, event) => Math.max(latest, event.at), 0));
      if (!projected.ok || !isMatchOver(projected.value.clock.state, projected.value.clock.period, match.format)) {
        return err({ kind: "match-not-over" as const });
      }
      await deps.claims.release(match.id, deviceId, epoch);
      return ok({ released: true as const });
    }),
  );
}

/** The device's own record of a match's claim (Dexie `claims`, LES-9): who held it, at which epoch, and how it ended. */
export interface LocalClaim {
  readonly matchId: string;
  readonly deviceId: string;
  readonly epoch: number;
  readonly status: "held" | "lost" | "released";
  readonly claimedAt: number;
}

/** The local operations the orphan rule needs; the local event log implements them. */
export interface ClaimLedger {
  getClaim(matchId: string): Promise<LocalClaim | null>;
  setClaim(claim: LocalClaim): Promise<void>;
  /** Atomically moves every pending row of the match out of the upload queue into the orphans store (MRC-5). */
  orphanPending(matchId: string, epoch: number, orphanedAt: number): Promise<void>;
}

/** What the console learns from a claim answer, after the local bookkeeping. */
export type ClaimOutcome =
  | { readonly kind: "held"; readonly claim: LocalClaim }
  | {
      readonly kind: "held-by-other";
      readonly epoch: number;
      readonly claimedAt: string | null;
      readonly syncedAt: string | null;
      /** True when this answer made the device lose a claim it held: its pending rows were orphaned. */
      readonly orphaned: boolean;
    };

/**
 * The orphan rule (MRC-5, design "Orphaned rows"). Pending rows belong to the claim they were recorded under:
 * - granted at the epoch held locally: nothing changes, pending rows stay in the queue;
 * - granted at a different epoch while the local claim is `held`: the old epoch's pending rows become orphans FIRST,
 *   then the new claim is stored (a later re-claim never uploads them). The exception is exactly the next epoch: every
 *   change of holder adds one and a release adds none, so `epoch + 1` can only be this device claiming again after its
 *   own release (PD-8: a leave-release that reached the server but not the device's own claim record). Nobody else
 *   wrote in between, so the pending rows stay and upload under the new epoch;
 * - held by another device while the local claim is `held`: the claim is lost and its pending rows are orphaned;
 * - no local claim (rows left by step 4.2): nothing is orphaned, those rows upload under the first claim granted.
 */
export async function applyClaimResponse(
  ledger: ClaimLedger,
  matchId: string,
  deviceId: string,
  response: ClaimResponse,
  now: number,
): Promise<ClaimOutcome> {
  const local = await ledger.getClaim(matchId);

  if (response.status === "granted") {
    if (local !== null && local.status === "held" && local.epoch === response.epoch) return { kind: "held", claim: local };
    if (local !== null && local.status === "held" && response.epoch !== local.epoch + 1) await ledger.orphanPending(matchId, local.epoch, now);
    const claim: LocalClaim = { matchId, deviceId, epoch: response.epoch, status: "held", claimedAt: now };
    await ledger.setClaim(claim);
    return { kind: "held", claim };
  }

  const orphaned = local !== null && local.status === "held";
  if (orphaned) {
    await ledger.orphanPending(matchId, local.epoch, now);
    await ledger.setClaim({ ...local, status: "lost" });
  }
  return { kind: "held-by-other", epoch: response.epoch, claimedAt: response.claimedAt, syncedAt: response.syncedAt, orphaned };
}

/**
 * The push answered claim-lost: same rule as above for a claim that is still `held` locally. Returns whether it
 * orphaned anything (false when the claim was not held, e.g. the claim check already handled it).
 */
export async function handleClaimLost(ledger: ClaimLedger, matchId: string, now: number): Promise<boolean> {
  const local = await ledger.getClaim(matchId);
  if (local === null || local.status !== "held") return false;
  await ledger.orphanPending(matchId, local.epoch, now);
  await ledger.setClaim({ ...local, status: "lost" });
  return true;
}
