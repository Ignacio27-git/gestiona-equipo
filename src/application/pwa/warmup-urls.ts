const MATCH_PATH = /^\/equipos\/([^/]+)\/partidos\/([^/]+)(?:\/(?:directo|alineacion))?\/?$/;

/**
 * The pages to keep ready offline for the match a pathname belongs to: its live console and its lineup. Opened from
 * the match page, the console or the lineup alike; anything else warms nothing.
 */
export function warmupUrls(pathname: string): string[] {
  const match = MATCH_PATH.exec(pathname);
  if (match === null || match[2] === "nuevo") return [];
  const base = `/equipos/${match[1]}/partidos/${match[2]}`;
  return [`${base}/directo`, `${base}/alineacion`];
}
