import { describe, expect, test } from "vitest";

import { classifyRequest, type RequestFacts, type Route } from "@/application/pwa/classify-request";

const ORIGIN = "https://app.example.test";

const facts = (overrides: Partial<RequestFacts> & { path: string }): RequestFacts => {
  const { path, ...rest } = overrides;
  return { method: "GET", url: `${ORIGIN}${path}`, selfOrigin: ORIGIN, mode: "navigate", headers: {}, ...rest };
};

const PASSTHROUGH: Route = { kind: "passthrough" };

describe("classifyRequest", () => {
  test.each<[string, RequestFacts, Route]>([
    ["POST (Server Action)", facts({ path: "/equipos/t1", method: "POST" }), PASSTHROUGH],
    ["lowercase method is normalised", facts({ path: "/equipos/t1", method: "post" }), PASSTHROUGH],
    [
      "cross-origin",
      facts({ path: "/equipos/t1", url: "https://other.example.test/equipos/t1" }),
      PASSTHROUGH,
    ],
    ["_rsc query", facts({ path: "/equipos/t1?_rsc=abc", mode: "cors" }), PASSTHROUGH],
    ["RSC header", facts({ path: "/equipos/t1", mode: "cors", headers: { rsc: "1" } }), PASSTHROUGH],
    [
      "Next-Router-Prefetch header",
      facts({ path: "/equipos/t1", mode: "cors", headers: { "next-router-prefetch": "1" } }),
      PASSTHROUGH,
    ],
    ["the service worker itself", facts({ path: "/sw.js", mode: "same-origin" }), PASSTHROUGH],
    ["image optimiser", facts({ path: "/_next/image?url=%2Fa.png&w=64&q=75", mode: "no-cors" }), PASSTHROUGH],
    ["splash images", facts({ path: "/splash/iphone-1.png", mode: "no-cors" }), PASSTHROUGH],
    ["home page", facts({ path: "/" }), { kind: "navigation-fallback" }],
    ["unrelated subresource", facts({ path: "/api/ping", mode: "cors" }), PASSTHROUGH],
  ])("%s -> passthrough/fallback", (_name, request, expected) => {
    expect(classifyRequest(request)).toEqual(expected);
  });

  test.each(["/entrar", "/entrar?next=%2Fequipos", "/entrar/"])("%s purges and passes through", (path) => {
    expect(classifyRequest(facts({ path }))).toEqual({ kind: "passthrough", purge: true });
  });

  test("/entrarx is not /entrar", () => {
    expect(classifyRequest(facts({ path: "/entrarx" }))).toEqual({ kind: "navigation-fallback" });
  });

  test("versioned static assets are cache-first", () => {
    expect(classifyRequest(facts({ path: "/_next/static/chunks/x.js", mode: "no-cors" }))).toEqual({ kind: "static" });
    expect(classifyRequest(facts({ path: "/_next/static/media/f.woff2?dpl=1", mode: "cors" }))).toEqual({ kind: "static" });
  });

  test.each(["/fonts/archivo-latin.woff2", "/icons/icon-192.png", "/manifest.webmanifest"])("%s is shell", (path) => {
    expect(classifyRequest(facts({ path, mode: "no-cors" }))).toEqual({ kind: "shell" });
  });

  test("navigations under /equipos are pages keyed by origin and pathname", () => {
    expect(classifyRequest(facts({ path: "/equipos/abc/partidos/m1/directo" }))).toEqual({
      kind: "page",
      key: `${ORIGIN}/equipos/abc/partidos/m1/directo`,
    });
    expect(classifyRequest(facts({ path: "/equipos" }))).toEqual({ kind: "page", key: `${ORIGIN}/equipos` });
    expect(classifyRequest(facts({ path: "/equipos?aviso=ok" }))).toEqual({ kind: "page", key: `${ORIGIN}/equipos` });
  });

  test("/equiposx is not under /equipos", () => {
    expect(classifyRequest(facts({ path: "/equiposx" }))).toEqual({ kind: "navigation-fallback" });
  });

  test("a non-navigation GET under /equipos is passed through", () => {
    expect(classifyRequest(facts({ path: "/equipos/t1/export", mode: "cors" }))).toEqual(PASSTHROUGH);
  });

  test("/admin navigations get the fallback and are never cached", () => {
    expect(classifyRequest(facts({ path: "/admin" }))).toEqual({ kind: "navigation-fallback" });
    expect(classifyRequest(facts({ path: "/admin/rfaf" }))).toEqual({ kind: "navigation-fallback" });
  });

  test.each(["/equipos/abc/familias", "/equipos/abc/familias?x=1", "/equipos/abc/familias/"])(
    "the coach family page %s is never page-cached (it can show a one-time link)",
    (path) => {
      expect(classifyRequest(facts({ path }))).toEqual(PASSTHROUGH);
    },
  );

  test("other team pages stay page-cached next to the family page", () => {
    expect(classifyRequest(facts({ path: "/equipos/abc" }))).toEqual({ kind: "page", key: `${ORIGIN}/equipos/abc` });
    expect(classifyRequest(facts({ path: "/equipos/abc/partidos" }))).toEqual({
      kind: "page",
      key: `${ORIGIN}/equipos/abc/partidos`,
    });
    expect(classifyRequest(facts({ path: "/equipos/abc/familiasx" }))).toEqual({
      kind: "page",
      key: `${ORIGIN}/equipos/abc/familiasx`,
    });
  });

  test("the public family page is pinned to the navigation fallback (network only, never stored)", () => {
    expect(classifyRequest(facts({ path: "/familias/Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4" }))).toEqual({
      kind: "navigation-fallback",
    });
    expect(classifyRequest(facts({ path: "/familias/abc/" }))).toEqual({ kind: "navigation-fallback" });
  });

  test("a malformed URL is passed through", () => {
    expect(classifyRequest(facts({ path: "/", url: "not a url" }))).toEqual(PASSTHROUGH);
  });
});
