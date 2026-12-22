/** True when `pathname` is `prefix` itself or lives below it (`/entrar` matches `/entrar/x`, not `/entrarx`). */
export function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** True for the coach's family-link page, `/equipos/<id>/familias[/...]`: it can render a one-time link, so it is never stored. */
export function isFamilyLinkPage(pathname: string): boolean {
  const segments = pathname.split("/");
  return segments[1] === "equipos" && segments[2] !== undefined && segments[2] !== "" && segments[3] === "familias";
}
