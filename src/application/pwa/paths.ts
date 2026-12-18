/** True when `pathname` is `prefix` itself or lives below it (`/entrar` matches `/entrar/x`, not `/entrarx`). */
export function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
