import { describe, expect, it } from "vitest";

import type { Match, RecordedEvent } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";

import type { MatchEventStore } from "./event-store";
import type { LiveFailure } from "./live-ports";
import { classifyOutcome, MAX_PUSH_BATCH, pushEvents } from "./push-events";
import { RecordingClaimLostError } from "./recording-claim";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof liveSetup>>;

async function withMatch(...players: string[]) {
  const s = await liveSetup();
  for (const id of players) await s.squad.savePlayer(s.teamId, { id, teamId: s.teamId, name: id, shirtNumbers: {} });
  const saved = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent: "Betis", isHome: true, date: "2026-12-20" });
  if (!saved.ok) throw new Error("fixture failed");
  return { s, match: saved.value as Match };
}

const lineup = { id: "l1", at: 1_000, type: "lineup-set", starters: ["a"], bench: ["b"] };
const start = { id: "s1", at: 2_000, type: "period-started" };
const pause = { id: "p1", at: 3_000, type: "clock-paused" };
const resume = { id: "r1", at: 4_000, type: "clock-resumed" };

const push = (s: Setup, match: Match, events: readonly unknown[], viewer = COACH, deps: Setup["deps"] = s.deps) =>
  pushEvents(deps, viewer, { teamId: s.teamId, matchId: match.id, events });

describe("classifyOutcome (ES-14, S9.2)", () => {
  const permanent: [LiveFailure, string][] = [
    [{ kind: "invalid", issues: [{ field: "at", code: "not-integer" }] }, "invalid"],
    [{ kind: "invalid", issues: [{ field: "eventId", code: "duplicate", eventId: "e1" }] }, "duplicate"],
    [{ kind: "event-not-allowed" }, "event-not-allowed"],
    [{ kind: "undo-not-allowed" }, "undo-not-allowed"],
    [{ kind: "match-started" }, "match-started"],
    [{ kind: "not-found" }, "not-found"],
    [{ kind: "forbidden" }, "forbidden"],
    [{ kind: "claim-lost" }, "claim-lost"],
  ];

  it.each(permanent)("treats %j as permanent: %s", (failure, reason) => {
    expect(classifyOutcome(failure)).toEqual({ class: "permanent", reason });
  });

  it("treats an invalid failure without issues as plain invalid", () => {
    expect(classifyOutcome({ kind: "invalid", issues: [] })).toEqual({ class: "permanent", reason: "invalid" });
  });

  it("treats unavailable, an expired session and a thrown call as transient", () => {
    expect(classifyOutcome({ kind: "unavailable" })).toEqual({ class: "transient", reason: "unavailable" });
    expect(classifyOutcome({ kind: "unauthenticated" })).toEqual({ class: "transient", reason: "session-expired" });
    expect(classifyOutcome({ kind: "thrown" })).toEqual({ class: "transient", reason: "unavailable" });
  });

  it("never marks claim-lost as a stall: it is the only permanent reason the sync engine routes to orphaning", () => {
    expect(classifyOutcome({ kind: "claim-lost" })).toMatchObject({ class: "permanent", reason: "claim-lost" });
  });
});

describe("pushEvents", () => {
  it("returns one result per event in input order with the server sequences and the fresh log (S1)", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await push(s, match, [lineup, start, pause]);

    expect(result.results).toEqual([
      { eventId: "l1", status: "stored", sequence: 1 },
      { eventId: "s1", status: "stored", sequence: 2 },
      { eventId: "p1", status: "stored", sequence: 3 },
    ]);
    expect(result.log?.map((record) => record.id)).toEqual(["l1", "s1", "p1"]);
    expect(await s.events.list(match.id)).toHaveLength(3);
  });

  it("reports already-present events with their stored sequence and never duplicates (S2, S3, S4)", async () => {
    const { s, match } = await withMatch("a", "b");
    await push(s, match, [lineup, start, pause]);

    const retry = await push(s, match, [lineup, start, pause, resume]);

    expect(retry.results).toEqual([
      { eventId: "l1", status: "already-present", sequence: 1 },
      { eventId: "s1", status: "already-present", sequence: 2 },
      { eventId: "p1", status: "already-present", sequence: 3 },
      { eventId: "r1", status: "stored", sequence: 4 },
    ]);
    expect(await s.events.list(match.id)).toHaveLength(4);
  });

  it("stops at the first permanent rejection: later events are skipped and not stored (S7)", async () => {
    const { s, match } = await withMatch("a", "b");
    const rejected = { id: "x1", at: 2_500, type: "bench-player-added", playerId: "b" };

    const result = await push(s, match, [lineup, start, rejected, pause]);

    expect(result.results.map((outcome) => [outcome.eventId, outcome.status])).toEqual([
      ["l1", "stored"],
      ["s1", "stored"],
      ["x1", "rejected"],
      ["p1", "skipped"],
    ]);
    expect(result.results[2]).toEqual({ eventId: "x1", status: "rejected", reason: "event-not-allowed" });
    expect(await s.events.list(match.id)).toHaveLength(2);
  });

  it("rejects the same id with different content as a duplicate (S5)", async () => {
    const { s, match } = await withMatch("a", "b");
    await push(s, match, [lineup, start]);

    const result = await push(s, match, [{ ...start, at: 9_999 }, pause]);

    expect(result.results).toEqual([
      { eventId: "s1", status: "rejected", reason: "duplicate" },
      { eventId: "p1", status: "skipped" },
    ]);
  });

  it("fails every outcome with the same reason when the viewer is not a member of the team (S2)", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await pushEvents(s.deps, COACH, { teamId: "b0000000-0000-4000-8000-0000000000b0", matchId: match.id, events: [lineup, start] });

    expect(result.results).toEqual([
      { eventId: "l1", status: "rejected", reason: "not-found" },
      { eventId: "s1", status: "rejected", reason: "not-found" },
    ]);
    expect(result.log).toBeNull();
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("fails every outcome as session-expired without a session", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await push(s, match, [lineup, start], null as never);

    expect(result.results).toEqual([
      { eventId: "l1", status: "transient", reason: "session-expired" },
      { eventId: "s1", status: "transient", reason: "session-expired" },
    ]);
  });

  /** An event store that takes `allowed` appends and then refuses like the server does after a takeover. */
  function fencedAfter(s: Setup, allowed: number): Setup["deps"] {
    let count = 0;
    const events: MatchEventStore = {
      list: (matchId) => s.events.list(matchId),
      async append(matchId, event) {
        count += 1;
        if (count > allowed) throw new RecordingClaimLostError();
        return s.events.append(matchId, event);
      },
    };
    return { ...s.deps, events };
  }

  it("fills every outcome with claim-lost when the claim is lost before the first event (S44)", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await push(s, match, [lineup, start], COACH, fencedAfter(s, 0));

    expect(result.results).toEqual([
      { eventId: "l1", status: "rejected", reason: "claim-lost" },
      { eventId: "s1", status: "rejected", reason: "claim-lost" },
    ]);
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("keeps what was stored before a mid-batch takeover and marks the rest claim-lost", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await push(s, match, [lineup, start, pause], COACH, fencedAfter(s, 1));

    expect(result.results).toEqual([
      { eventId: "l1", status: "stored", sequence: 1 },
      { eventId: "s1", status: "rejected", reason: "claim-lost" },
      { eventId: "p1", status: "rejected", reason: "claim-lost" },
    ]);
    expect(result.log?.map((record) => record.id)).toEqual(["l1"]);
  });

  it("answers transient for an unavailable store and skips the events after it (S9)", async () => {
    const { s, match } = await withMatch("a", "b");
    await push(s, match, [lineup]);
    let calls = 0;
    const flaky: MatchEventStore = {
      list: async (matchId) => {
        calls += 1;
        if (calls > 1) throw new Error("down");
        return s.events.list(matchId);
      },
      append: (matchId, event) => s.events.append(matchId, event),
    };

    const result = await push(s, match, [lineup, start, pause], COACH, { ...s.deps, events: flaky });

    expect(result.results.map((outcome) => outcome.status)).toEqual(["already-present", "transient", "skipped"]);
    expect(result.results[1]).toEqual({ eventId: "s1", status: "transient", reason: "unavailable" });
  });

  it("answers transient when an accepted event cannot be read back with its server sequence", async () => {
    const { s, match } = await withMatch("a", "b");
    const blind: MatchEventStore = { list: async () => [], append: (matchId, event) => s.events.append(matchId, event) };

    const result = await push(s, match, [lineup, start], COACH, { ...s.deps, events: blind });

    expect(result.results).toEqual([
      { eventId: "l1", status: "transient", reason: "unavailable" },
      { eventId: "s1", status: "skipped" },
    ]);
    expect(result.log).toBeNull();
  });

  it("enforces the batch limit: more than 50 events are all rejected and nothing is stored (S1.1)", async () => {
    const { s, match } = await withMatch("a", "b");
    const events = Array.from({ length: MAX_PUSH_BATCH + 1 }, (_, n) => ({ id: `p${n}`, at: 1_000 + n, type: "clock-paused" }));

    const result = await push(s, match, events);

    expect(result.results).toHaveLength(MAX_PUSH_BATCH + 1);
    expect(result.results.every((outcome) => outcome.status === "rejected" && outcome.reason === "invalid")).toBe(true);
    expect(await s.events.list(match.id)).toEqual([]);
  });

  it("accepts a full batch of exactly 50 events", async () => {
    const { s, match } = await withMatch("a", "b");
    const events: unknown[] = [lineup, start];
    for (let n = 0; n < MAX_PUSH_BATCH - 2; n += 1) events.push({ id: `c${n}`, at: 5_000 + n * 2, type: n % 2 === 0 ? "clock-paused" : "clock-resumed" });

    const result = await push(s, match, events);

    expect(result.results).toHaveLength(MAX_PUSH_BATCH);
    expect(result.results.every((outcome) => outcome.status === "stored")).toBe(true);
    expect((result.log as readonly RecordedEvent[]).length).toBe(MAX_PUSH_BATCH);
  });

  it("names an event without a readable id with an empty id", async () => {
    const { s, match } = await withMatch("a", "b");

    const result = await push(s, match, [42, { at: 1 }]);

    expect(result.results).toEqual([
      { eventId: "", status: "rejected", reason: "invalid" },
      { eventId: "", status: "skipped" },
    ]);
  });
});
