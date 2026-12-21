import { describe, expect, it } from "vitest";

import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createFamilyLinkStore } from "@/infrastructure/supabase/family-link-store";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const HASH = "ab".repeat(32);
const NOW = Date.UTC(2026, 11, 21, 10, 0);

function store(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { links: createFamilyLinkStore(fake.client, () => NOW), calls: fake.calls };
}

/** Every column list a query selects: the hash must never be among them. */
const selected = (calls: readonly RecordedCall[]) =>
  calls.flatMap((call) => call.steps.filter(([name]) => name === "select").map(([, columns]) => String(columns)));

describe("status", () => {
  it("reads only the team id and the two dates, and maps them to epoch ms", async () => {
    const { links, calls } = store(() => ({
      data: { created_at: "2026-12-20T09:00:00+00:00", rotated_at: "2026-12-21T09:00:00.500+00:00" },
      error: null,
    }));

    expect(await links.status(TEAM)).toEqual({ createdAt: Date.UTC(2026, 11, 20, 9), rotatedAt: Date.UTC(2026, 11, 21, 9, 0, 0, 500) });

    expect(calls[0]?.root).toEqual(["from", "team_family_links"]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(selected(calls)).toEqual(["created_at,rotated_at"]);
  });

  it("keeps a never-rotated link's rotatedAt null and answers null when the team has no row", async () => {
    const never = store(() => ({ data: { created_at: "2026-12-20T09:00:00+00:00", rotated_at: null }, error: null }));
    expect((await never.links.status(TEAM))?.rotatedAt).toBeNull();

    expect(await store(() => ({ data: null, error: null })).links.status(TEAM)).toBeNull();
  });

  it("throws on a read error or a malformed row, without echoing the backend", async () => {
    await expect(store(() => ({ data: null, error: { code: "42501", message: "secret" } })).links.status(TEAM)).rejects.toThrow(
      "Could not load the family link",
    );
    await expect(store(() => ({ data: { created_at: 5, rotated_at: null }, error: null })).links.status(TEAM)).rejects.toThrow(
      "Malformed family link row",
    );
  });
});

describe("create", () => {
  it("inserts the team and the hash and requests no row back (no select, so no read of token_hash)", async () => {
    const { links, calls } = store(() => ({ data: null, error: null }));

    expect(await links.create(TEAM, HASH)).toBe("created");

    expect(calls[0]?.root).toEqual(["from", "team_family_links"]);
    expect(calls[0]?.steps).toEqual([["insert", { team_id: TEAM, token_hash: HASH }]]);
  });

  it("maps a unique violation to exists", async () => {
    const { links } = store(() => ({ data: null, error: { code: "23505" } }));

    expect(await links.create(TEAM, HASH)).toBe("exists");
  });

  it("never maps a permission error to exists: it throws, and only generic text", async () => {
    const { links } = store(() => ({ data: null, error: { code: "42501", message: "secret detail" } }));

    await expect(links.create(TEAM, HASH)).rejects.toThrow("Could not create the family link");
  });
});

describe("rotate", () => {
  it("replaces the hash and stamps rotated_at, asking back the team id only", async () => {
    const { links, calls } = store(() => ({ data: [{ team_id: TEAM }], error: null }));

    expect(await links.rotate(TEAM, HASH)).toBe("rotated");

    expect(calls[0]?.steps).toContainEqual(["update", { token_hash: HASH, rotated_at: new Date(NOW).toISOString() }]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(selected(calls)).toEqual(["team_id"]);
  });

  it("answers missing when no row was updated (no link, or RLS hides it)", async () => {
    const { links } = store(() => ({ data: [], error: null }));

    expect(await links.rotate(TEAM, HASH)).toBe("missing");
  });

  it("throws on an error, and 42501 is an error, never a missing link", async () => {
    const { links } = store(() => ({ data: null, error: { code: "42501" } }));

    await expect(links.rotate(TEAM, HASH)).rejects.toThrow("Could not replace the family link");
  });
});

describe("remove", () => {
  it("deletes the row of the team", async () => {
    const { links, calls } = store(() => ({ data: null, error: null }));

    await links.remove(TEAM);

    expect(calls[0]?.root).toEqual(["from", "team_family_links"]);
    expect(calls[0]?.steps).toEqual([["delete"], ["eq", "team_id", TEAM]]);
  });

  it("throws on an error", async () => {
    const { links } = store(() => ({ data: null, error: { code: "42501" } }));

    await expect(links.remove(TEAM)).rejects.toThrow("Could not remove the family link");
  });
});

describe("the whole adapter", () => {
  it("never selects token_hash in any query", async () => {
    const { links, calls } = store(() => ({ data: [{ team_id: TEAM }], error: null }));

    await links.status(TEAM).catch(() => undefined);
    await links.create(TEAM, HASH);
    await links.rotate(TEAM, HASH);
    await links.remove(TEAM);

    expect(selected(calls).join(",")).not.toContain("token_hash");
  });
});
