import { describe, expect, it } from "vitest";

import { decideAccess, sanitizeNext, SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";

describe("decideAccess (optimistic redirects, AS-6)", () => {
  it("sends an anonymous visitor of a protected route to login, remembering where they were going (S-AS-5)", () => {
    expect(decideAccess({ pathname: "/equipos", search: "", authenticated: false })).toEqual({
      kind: "redirect",
      location: "/entrar?next=%2Fequipos",
    });
    expect(decideAccess({ pathname: "/admin/entrenadores", search: "?q=ana", authenticated: false })).toEqual({
      kind: "redirect",
      location: "/entrar?next=%2Fadmin%2Fentrenadores%3Fq%3Dana",
    });
  });

  it("does not treat a look-alike prefix as protected", () => {
    expect(decideAccess({ pathname: "/equiposx", search: "", authenticated: false })).toEqual({ kind: "next" });
    expect(decideAccess({ pathname: "/administrar", search: "", authenticated: false })).toEqual({ kind: "next" });
  });

  it("keeps the public routes public, including the home page the smoke test uses", () => {
    for (const pathname of ["/", "/entrar", "/muestrario"]) {
      expect(decideAccess({ pathname, search: "", authenticated: false })).toEqual({ kind: "next" });
    }
  });

  it("lets an authenticated visitor through to protected routes", () => {
    expect(decideAccess({ pathname: "/equipos", search: "", authenticated: true })).toEqual({ kind: "next" });
    expect(decideAccess({ pathname: "/admin/equipos/abc", search: "", authenticated: true })).toEqual({ kind: "next" });
  });

  it("sends an authenticated visitor of the login screen to my teams (S-AS-6) but leaves the home alone", () => {
    expect(decideAccess({ pathname: "/entrar", search: "?next=%2Fadmin", authenticated: true })).toEqual({
      kind: "redirect",
      location: "/equipos",
    });
    expect(decideAccess({ pathname: "/", search: "", authenticated: true })).toEqual({ kind: "next" });
  });

  it("shows the login screen to a visitor whose session a page found invalid, instead of looping back to my teams", () => {
    // The Proxy only verifies the access token locally; a revoked session (password reset, deactivation)
    // still looks authenticated to it until the token expires, while the pages ask the Auth server.
    expect(decideAccess({ pathname: "/entrar", search: "?sesion=caducada", authenticated: true })).toEqual({ kind: "next" });
    expect(decideAccess({ pathname: "/entrar", search: "?next=%2Fequipos&sesion=caducada", authenticated: true })).toEqual({
      kind: "next",
    });
    // Only that exact marker counts.
    expect(decideAccess({ pathname: "/entrar", search: "?sesion=otra", authenticated: true })).toEqual({
      kind: "redirect",
      location: "/equipos",
    });
    expect(SESSION_EXPIRED_LOGIN).toBe("/entrar?sesion=caducada");
  });
});

describe("sanitizeNext (open redirect guard)", () => {
  it("keeps a same-origin relative path with its query", () => {
    expect(sanitizeNext("/equipos")).toBe("/equipos");
    expect(sanitizeNext("/admin/equipos/abc?tab=1")).toBe("/admin/equipos/abc?tab=1");
  });

  it.each([
    ["protocol-relative URL", "//evil.example"],
    ["absolute URL", "https://evil.example/equipos"],
    ["backslash host", "/\\evil.example"],
    ["tab inside the slashes (browsers strip it)", "/\t/evil.example"],
    ["newline", "/equipos\n//evil.example"],
    ["javascript scheme", "javascript:alert(1)"],
    ["no leading slash", "equipos"],
    ["the login screen itself", "/entrar"],
    ["the login screen with a query", "/entrar?next=/equipos"],
    ["empty", ""],
  ])("falls back to my teams for %s", (_name, value) => {
    expect(sanitizeNext(value)).toBe("/equipos");
  });

  it("falls back to my teams for non-strings", () => {
    expect(sanitizeNext(undefined)).toBe("/equipos");
    expect(sanitizeNext(["/admin"])).toBe("/equipos");
  });
});
