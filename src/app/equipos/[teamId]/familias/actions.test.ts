import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createFamilyLinkAs: vi.fn(),
  regenerateFamilyLinkAs: vi.fn(),
  deactivateFamilyLinkAs: vi.fn(),
  refresh: vi.fn(),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({
  createFamilyLinkAs: mocks.createFamilyLinkAs,
  regenerateFamilyLinkAs: mocks.regenerateFamilyLinkAs,
  deactivateFamilyLinkAs: mocks.deactivateFamilyLinkAs,
}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { familyLinkAction } from "@/app/equipos/[teamId]/familias/actions";
import { INITIAL_STATE } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";

const TEAM_ID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "A".repeat(43);

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockClear();
});

describe("familyLinkAction", () => {
  it("creates a link and returns the token in the state only, then refreshes the page", async () => {
    mocks.createFamilyLinkAs.mockResolvedValue({ ok: true, value: { token: TOKEN } });

    const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "create" }));

    expect(state).toEqual({ kind: "shown", token: TOKEN });
    expect(mocks.createFamilyLinkAs).toHaveBeenCalledWith(TEAM_ID);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("regenerates only with confirmed=yes", async () => {
    mocks.regenerateFamilyLinkAs.mockResolvedValue({ ok: true, value: { token: TOKEN } });

    const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "regenerate", confirmed: "yes" }));

    expect(state).toEqual({ kind: "shown", token: TOKEN });
    expect(mocks.regenerateFamilyLinkAs).toHaveBeenCalledWith(TEAM_ID, true);
  });

  it.each([["missing", {}], ["no", { confirmed: "no" }], ["true", { confirmed: "true" }]])(
    "passes confirmed=false to the use case when the confirmation is %s",
    async (_name, extra) => {
      mocks.regenerateFamilyLinkAs.mockResolvedValue({ ok: false, error: { kind: "unconfirmed" } });

      const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "regenerate", ...extra }));

      expect(mocks.regenerateFamilyLinkAs).toHaveBeenCalledWith(TEAM_ID, false);
      expect(state).toEqual({ kind: "error", message: "Confirma la acción para continuar." });
      expect(mocks.refresh).not.toHaveBeenCalled();
    },
  );

  it("deactivates with confirmed=yes and reports it without any token", async () => {
    mocks.deactivateFamilyLinkAs.mockResolvedValue({ ok: true, value: undefined });

    const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "deactivate", confirmed: "yes" }));

    expect(state).toEqual({ kind: "deactivated" });
    expect(mocks.deactivateFamilyLinkAs).toHaveBeenCalledWith(TEAM_ID, true);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("deactivation without confirmation is refused", async () => {
    mocks.deactivateFamilyLinkAs.mockResolvedValue({ ok: false, error: { kind: "unconfirmed" } });

    const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "deactivate" }));

    expect(mocks.deactivateFamilyLinkAs).toHaveBeenCalledWith(TEAM_ID, false);
    expect(state.kind).toBe("error");
  });

  it("explains that a link already exists without disclosing anything", async () => {
    mocks.createFamilyLinkAs.mockResolvedValue({ ok: false, error: { kind: "exists" } });

    const state = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "create" }));

    expect(state).toEqual({
      kind: "error",
      message: "El equipo ya tiene un enlace activo. Si lo necesitas de nuevo, regéneralo.",
    });
  });

  it("sends an expired session to the login page", async () => {
    mocks.createFamilyLinkAs.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });

    await expect(familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "create" }))).rejects.toThrow(
      /NEXT_REDIRECT:\/entrar/,
    );
  });

  it("reaches no use case for a malformed team id or an unknown intent", async () => {
    const badTeam = await familyLinkAction(INITIAL_STATE, form({ teamId: "nope", intent: "create" }));
    const badIntent = await familyLinkAction(INITIAL_STATE, form({ teamId: TEAM_ID, intent: "erase" }));

    expect(badTeam).toEqual({ kind: "error", message: "No se ha encontrado el equipo." });
    expect(badIntent).toEqual({ kind: "error", message: "No se ha podido completar la operación. Inténtalo de nuevo." });
    expect(mocks.createFamilyLinkAs).not.toHaveBeenCalled();
    expect(mocks.regenerateFamilyLinkAs).not.toHaveBeenCalled();
    expect(mocks.deactivateFamilyLinkAs).not.toHaveBeenCalled();
  });
});
