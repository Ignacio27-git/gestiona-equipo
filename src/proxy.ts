import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { decideAccess } from "@/application/access/route-guard";
import { refreshSession } from "@/composition/proxy";

/**
 * Refreshes the Supabase session cookie and redirects optimistically (AS-4).
 * It is not an authorization check: every Server Function and the database
 * policies decide on their own.
 */
export async function proxy(request: NextRequest) {
  const session = await refreshSession(request);
  const decision = decideAccess({
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    authenticated: session.authenticated,
  });

  const response =
    decision.kind === "redirect"
      ? NextResponse.redirect(new URL(decision.location, request.url))
      : NextResponse.next({ request });
  return session.apply(response);
}

// Only the routes that depend on a session run through here: the showcase stays public and untouched, and the root
// path is answered by the redirect in next.config.ts before the proxy, so the deployed smoke test never depends on
// Supabase being reachable.
export const config = {
  matcher: ["/entrar", "/equipos/:path*", "/admin/:path*"],
};
