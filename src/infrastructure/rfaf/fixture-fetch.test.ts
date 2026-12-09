// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { createFixtureFetch } from "./fixture-fetch";

const read = (name: string) => (name === "team.html" ? Uint8Array.from([0x54]) : name === "calendar.html" ? Uint8Array.from([0x43]) : undefined);

describe("createFixtureFetch (offline transport, TI-8)", () => {
  test("serves the team and calendar fixtures by page path, as ISO-8859-15 HTML", async () => {
    const fixtureFetch = createFixtureFetch(read);
    const team = await fixtureFetch("https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1", {});
    expect(team.status).toBe(200);
    expect(team.headers.get("content-type")).toBe("text/html;charset=ISO-8859-15");
    expect([...new Uint8Array(await team.arrayBuffer())]).toEqual([0x54]);
    const calendar = await fixtureFetch("https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?CodJornada=9", {});
    expect([...new Uint8Array(await calendar.arrayBuffer())]).toEqual([0x43]);
  });

  test("any other page is a 404, and the real network is never touched", async () => {
    const globalFetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const fixtureFetch = createFixtureFetch(read);
    expect((await fixtureFetch("https://www.rfaf.es/pnfg/NPcd/NFG_LstEquipos", {})).status).toBe(404);
    expect(globalFetch).not.toHaveBeenCalled();
    globalFetch.mockRestore();
  });

  test("a missing fixture file is a 404 too", async () => {
    const fixtureFetch = createFixtureFetch(() => undefined);
    expect((await fixtureFetch("https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos", {})).status).toBe(404);
  });
});
