import "server-only";

/**
 * Session cookie attributes. The browser never talks to Supabase (D-25), so
 * scripts have no reason to read the tokens: HttpOnly keeps them out of reach of XSS.
 */
export function authCookieOptions(nodeEnv: string | undefined = process.env.NODE_ENV) {
  return { httpOnly: true, sameSite: "lax", path: "/", secure: nodeEnv === "production" } as const;
}
