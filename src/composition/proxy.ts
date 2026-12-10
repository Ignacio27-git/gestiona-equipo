import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { refreshAuthSession } from "@/infrastructure/supabase/proxy-session";

type RefreshedCookie = { name: string; value: string; options: object };

export interface RefreshedSession {
  authenticated: boolean;
  /** Carries the refreshed cookies and cache headers onto the response the proxy ends up returning. */
  apply<T extends NextResponse>(response: T): T;
}

/**
 * Refreshes the session for one proxy request. Refreshed cookies also go onto
 * the request so Server Components rendered in this same request see them.
 */
export async function refreshSession(request: NextRequest): Promise<RefreshedSession> {
  let cookies: RefreshedCookie[] = [];
  let headers: Record<string, string> = {};

  const { authenticated } = await refreshAuthSession(readSupabaseEnv(), {
    getAll: () => request.cookies.getAll().map(({ name, value }) => ({ name, value })),
    setAll(refreshed, refreshedHeaders) {
      for (const { name, value } of refreshed) request.cookies.set(name, value);
      cookies = refreshed;
      headers = refreshedHeaders;
    },
  });

  return {
    authenticated,
    apply(response) {
      for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      return response;
    },
  };
}
