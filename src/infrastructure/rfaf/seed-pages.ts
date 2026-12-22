// Seeded capture for the spike (step 0.6, task 3.2a). The user navigated rfaf.es by hand and gave
// the public URLs below, so the capture needs no discovery crawl. Only public competition and team
// codes appear here: no personal data. The default target team is the user-provided one (P2).
import { createRfafClient, type CapturedResponse, type RfafClientDeps } from "./client";

export interface SeedPage {
  /** Stable file name stem for the raw capture (`<name>.html`). */
  name: string;
  url: string;
}

export const SEED_PAGES: readonly SeedPage[] = [
  {
    name: "calendar",
    url: "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9",
  },
  {
    name: "team",
    url: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796",
  },
];

/**
 * Fetches the seed pages in order through the guarded client (contact, honest UA, 3 s spacing,
 * request cap, single host, no retry except one session repeat of an empty 200 with a cookie, D-54).
 * The session cookie, if any, comes from the first response.
 */
export async function captureSeedPages(
  deps: Omit<RfafClientDeps, "onResponse">,
  onPage: (name: string, page: CapturedResponse) => void,
  pages: readonly SeedPage[] = SEED_PAGES,
): Promise<{ requestCount: number }> {
  let current = "";
  const client = createRfafClient({ ...deps, onResponse: (page) => onPage(current, page) });
  for (const page of pages) {
    current = page.name;
    await client.get(page.url);
  }
  return { requestCount: client.requestCount() };
}
