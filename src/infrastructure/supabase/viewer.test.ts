import { describe, expect, it } from "vitest";

import { createViewerSource, type ViewerClient } from "@/infrastructure/supabase/viewer";

function client(options: {
  user: { id: string } | null;
  authError?: { status?: number } | null;
  admin?: unknown;
  rpcError?: unknown;
}): ViewerClient & { rpcCalls: string[] } {
  const rpcCalls: string[] = [];
  return {
    rpcCalls,
    auth: { getUser: async () => ({ data: { user: options.user }, error: options.authError ?? null }) },
    rpc: async (fn: string) => {
      rpcCalls.push(fn);
      return { data: options.admin ?? false, error: options.rpcError ?? null };
    },
  };
}

describe("createViewerSource", () => {
  it("returns null without asking the database when nobody is signed in", async () => {
    const fake = client({ user: null, authError: { status: 400 } });

    expect(await createViewerSource(fake).current()).toBeNull();
    expect(fake.rpcCalls).toEqual([]);
  });

  it("returns a non-admin viewer when is_club_admin is false", async () => {
    const fake = client({ user: { id: "coachA" }, admin: false });

    expect(await createViewerSource(fake).current()).toEqual({ userId: "coachA", isClubAdmin: false });
    expect(fake.rpcCalls).toEqual(["is_club_admin"]);
  });

  it("returns an admin viewer when is_club_admin is true", async () => {
    const fake = client({ user: { id: "adminX" }, admin: true });

    expect(await createViewerSource(fake).current()).toEqual({ userId: "adminX", isClubAdmin: true });
  });

  it("fails closed to non-admin when the admin check errors", async () => {
    const fake = client({ user: { id: "adminX" }, admin: true, rpcError: { message: "boom" } });

    expect(await createViewerSource(fake).current()).toEqual({ userId: "adminX", isClubAdmin: false });
  });

  it("treats an auth error as no viewer even if a user object came back", async () => {
    const fake = client({ user: { id: "ghost" }, authError: { status: 403 } });

    expect(await createViewerSource(fake).current()).toBeNull();
  });
});
