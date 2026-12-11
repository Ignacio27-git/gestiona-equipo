// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const composition = vi.hoisted(() => ({ addGuestAs: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
);
vi.mock("@/composition", () => composition);
vi.mock("next/navigation", () => ({ redirect }));

import { addGuestAction } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/actions";

const TEAM = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const MATCH = "c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3";
const LINEUP = `/equipos/${TEAM}/partidos/${MATCH}/alineacion`;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const FIELDS = { teamId: TEAM, matchId: MATCH, name: "Pablo", shirtNumber: "12" };
const refused = (error: object) => ({ ok: false, error });

describe("addGuestAction", () => {
  beforeEach(() => {
    composition.addGuestAs.mockReset();
    redirect.mockClear();
  });

  it("adds the guest and goes back to the lineup with a notice", async () => {
    composition.addGuestAs.mockResolvedValue({ ok: true, value: { id: "g1" } });

    await expect(addGuestAction(form(FIELDS))).rejects.toThrow(`NEXT_REDIRECT:${LINEUP}?aviso=creado`);

    expect(composition.addGuestAs).toHaveBeenCalledWith({ teamId: TEAM, matchId: MATCH, name: "Pablo", shirtNumber: 12 });
  });

  it("sends no shirt number when the field is empty", async () => {
    composition.addGuestAs.mockResolvedValue({ ok: true, value: { id: "g1" } });

    await expect(addGuestAction(form({ ...FIELDS, shirtNumber: "" }))).rejects.toThrow("NEXT_REDIRECT");

    expect(composition.addGuestAs).toHaveBeenCalledWith({ teamId: TEAM, matchId: MATCH, name: "Pablo", shirtNumber: undefined });
  });

  it("turns a shirt number that is not a number into a field error, not a crash", async () => {
    composition.addGuestAs.mockResolvedValue(refused({ kind: "invalid", issues: [{ field: "shirtNumber", code: "not-integer" }] }));

    await expect(addGuestAction(form({ ...FIELDS, shirtNumber: "doce" }))).rejects.toThrow(`NEXT_REDIRECT:${LINEUP}?error=dorsal-invalido`);

    expect(composition.addGuestAs.mock.calls[0]?.[0].shirtNumber).toBeNaN();
  });

  it("returns to the lineup with one closed error code per refusal", async () => {
    const cases: [object, string][] = [
      [{ kind: "invalid", issues: [{ field: "name", code: "required" }] }, "jugador-nombre-obligatorio"],
      [{ kind: "invalid", issues: [{ field: "name", code: "out-of-range", min: 1, max: 60 }] }, "jugador-nombre-largo"],
      [{ kind: "match-started" }, "partido-iniciado"],
      [{ kind: "not-found" }, "no-encontrado"],
      [{ kind: "unavailable" }, "no-disponible"],
    ];
    for (const [error, code] of cases) {
      composition.addGuestAs.mockResolvedValue(refused(error));
      await expect(addGuestAction(form(FIELDS))).rejects.toThrow(`NEXT_REDIRECT:${LINEUP}?error=${code}`);
    }
  });

  it("sends an expired session to login", async () => {
    composition.addGuestAs.mockResolvedValue(refused({ kind: "unauthenticated" }));

    await expect(addGuestAction(form(FIELDS))).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");
  });

  it("never puts a malformed id in a URL", async () => {
    await expect(addGuestAction(form({ ...FIELDS, teamId: "nope" }))).rejects.toThrow("NEXT_REDIRECT:/equipos");
    await expect(addGuestAction(form({ ...FIELDS, matchId: "../x" }))).rejects.toThrow(`NEXT_REDIRECT:/equipos/${TEAM}/partidos?error=no-encontrado`);
    expect(composition.addGuestAs).not.toHaveBeenCalled();
  });
});
