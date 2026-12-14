import { describe, expect, test } from "vitest";

import {
  draftReady,
  EMPTY_DRAFT,
  substitutionDraft,
  type DraftState,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-draft";

const tap = (state: DraftState, place: "pitch" | "bench", playerId: string) =>
  substitutionDraft(state, { type: "tap", place, playerId });

describe("substitutionDraft", () => {
  test("starts empty and not ready", () => {
    expect(EMPTY_DRAFT).toEqual({ out: null, in: null });
    expect(draftReady(EMPTY_DRAFT)).toBe(false);
  });

  test("two taps select the pair in either order (S4.8)", () => {
    const pitchFirst = tap(tap(EMPTY_DRAFT, "pitch", "a"), "bench", "b");
    const benchFirst = tap(tap(EMPTY_DRAFT, "bench", "b"), "pitch", "a");
    expect(pitchFirst).toEqual({ out: "a", in: "b" });
    expect(benchFirst).toEqual(pitchFirst);
    expect(draftReady(pitchFirst)).toBe(true);
  });

  test("one tap alone is not ready", () => {
    const state = tap(EMPTY_DRAFT, "pitch", "a");
    expect(state).toEqual({ out: "a", in: null });
    expect(draftReady(state)).toBe(false);
  });

  test("tapping the selected player again deselects it", () => {
    expect(tap(tap(EMPTY_DRAFT, "bench", "b"), "bench", "b")).toEqual(EMPTY_DRAFT);
    expect(tap({ out: "a", in: "b" }, "pitch", "a")).toEqual({ out: null, in: "b" });
  });

  test("tapping another player of the same side replaces the choice", () => {
    expect(tap({ out: "a", in: null }, "pitch", "c")).toEqual({ out: "c", in: null });
    expect(tap({ out: "a", in: "b" }, "bench", "d")).toEqual({ out: "a", in: "d" });
  });

  test("a drop selects the pair whichever one was dragged (S4.9)", () => {
    const fromBench = substitutionDraft(EMPTY_DRAFT, {
      type: "drop",
      from: { place: "bench", playerId: "b" },
      onto: { place: "pitch", playerId: "a" },
    });
    const fromPitch = substitutionDraft(EMPTY_DRAFT, {
      type: "drop",
      from: { place: "pitch", playerId: "a" },
      onto: { place: "bench", playerId: "b" },
    });
    expect(fromBench).toEqual({ out: "a", in: "b" });
    expect(fromPitch).toEqual({ out: "a", in: "b" });
  });

  test("a drop between two players of the same side changes nothing", () => {
    const state = { out: "a", in: null };
    expect(
      substitutionDraft(state, {
        type: "drop",
        from: { place: "pitch", playerId: "x" },
        onto: { place: "pitch", playerId: "y" },
      }),
    ).toBe(state);
  });

  test("cancel clears the draft", () => {
    expect(substitutionDraft({ out: "a", in: "b" }, { type: "cancel" })).toEqual(EMPTY_DRAFT);
  });

  test("sync drops selections whose player is no longer on that side", () => {
    const pitch = new Set(["c"]);
    const bench = new Set(["b"]);
    expect(substitutionDraft({ out: "a", in: "b" }, { type: "sync", pitch, bench })).toEqual({ out: null, in: "b" });
    expect(substitutionDraft({ out: "c", in: "b" }, { type: "sync", pitch, bench })).toEqual({ out: "c", in: "b" });
  });

  test("sync keeps the very same state when nothing changed, so it cannot loop a re-render", () => {
    const state = { out: "c", in: "b" };
    expect(substitutionDraft(state, { type: "sync", pitch: new Set(["c"]), bench: new Set(["b"]) })).toBe(state);
  });
});
