import type { FetchLike } from "./client";

// Offline transport for the spike's default mode: answers the two NFG pages from the committed
// anonymized fixtures, so no request can leave the machine (TI-8, RP-9).
const FIXTURE_BY_PAGE: Record<string, string> = {
  NFG_VisEquipos: "team.html",
  NFG_VisCalendario_Vis: "calendar.html",
};

export function createFixtureFetch(read: (fixtureName: string) => Uint8Array | undefined): FetchLike {
  return async (url) => {
    const page = new URL(url).pathname.split("/").pop() ?? "";
    const name = FIXTURE_BY_PAGE[page];
    const bytes = name === undefined ? undefined : read(name);
    if (bytes === undefined) return new Response("fixture not found", { status: 404 });
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new Response(body, { status: 200, headers: { "Content-Type": "text/html;charset=ISO-8859-15" } });
  };
}
