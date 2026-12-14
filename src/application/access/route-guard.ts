/** Routes that need a session. Optimistic only: every Server Function re-checks (AS-4). */
const PROTECTED_PREFIXES = ["/equipos", "/admin"] as const;

export const LOGIN_PATH = "/entrar";
export const MY_TEAMS_PATH = "/equipos";

/**
 * Where a page sends a visitor whose session the Auth server no longer accepts (password reset, deactivation).
 * The Proxy only verifies the access token locally, so it still sees that visitor as authenticated until the token
 * expires: the marker stops it from bouncing them back to my teams in a redirect loop.
 */
export const SESSION_EXPIRED_LOGIN = `${LOGIN_PATH}?sesion=caducada`;

export type RouteDecision = { kind: "next" } | { kind: "redirect"; location: string };

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function decideAccess(request: {
  pathname: string;
  search: string;
  authenticated: boolean;
}): RouteDecision {
  const { pathname, search, authenticated } = request;
  if (!authenticated && PROTECTED_PREFIXES.some((prefix) => isUnder(pathname, prefix))) {
    return { kind: "redirect", location: `${LOGIN_PATH}?next=${encodeURIComponent(pathname + search)}` };
  }
  if (authenticated && pathname === LOGIN_PATH && new URLSearchParams(search).get("sesion") !== "caducada") {
    return { kind: "redirect", location: MY_TEAMS_PATH };
  }
  return { kind: "next" };
}

// Control characters make browsers rewrite the URL ("/\t/host" becomes "//host"); backslashes act as slashes.
const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/**
 * Accepts only a same-origin, path-absolute target for the post-login
 * redirect. Anything else, including the login screen itself, becomes "my teams".
 */
export function sanitizeNext(value: unknown): string {
  if (typeof value !== "string") return MY_TEAMS_PATH;
  const safe =
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !UNSAFE_CHARACTERS.test(value) &&
    !isUnder(value.split(/[?#]/)[0] ?? "", LOGIN_PATH);
  return safe ? value : MY_TEAMS_PATH;
}
