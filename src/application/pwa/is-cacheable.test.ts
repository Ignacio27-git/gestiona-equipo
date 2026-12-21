import { describe, expect, test } from "vitest";

import { isCacheable, type ResponseFacts } from "@/application/pwa/is-cacheable";

const base: ResponseFacts = {
  method: "GET",
  url: "https://app.example.test/equipos/t1",
  ok: true,
  type: "basic",
  redirected: false,
  contentType: "text/html; charset=utf-8",
};

describe("isCacheable", () => {
  test("accepts a plain HTML 200", () => {
    expect(isCacheable(base)).toBe(true);
  });

  test.each<[string, Partial<ResponseFacts>]>([
    ["non-GET", { method: "POST" }],
    ["not ok", { ok: false }],
    ["opaque", { type: "opaque" }],
    ["opaque redirect", { type: "opaqueredirect" }],
    ["error type", { type: "error" }],
    ["redirected (expired session)", { redirected: true }],
    ["not HTML", { contentType: "application/json" }],
    ["no content type", { contentType: null }],
    ["aviso param", { url: "https://app.example.test/equipos/t1?aviso=guardado" }],
    ["error param", { url: "https://app.example.test/equipos/t1?error=x" }],
    ["/entrar", { url: "https://app.example.test/entrar" }],
    ["/entrar subpath", { url: "https://app.example.test/entrar/otro" }],
    ["/admin", { url: "https://app.example.test/admin" }],
    ["/admin subpath", { url: "https://app.example.test/admin/rfaf" }],
    ["coach family page", { url: "https://app.example.test/equipos/t1/familias" }],
    ["coach family page subpath", { url: "https://app.example.test/equipos/t1/familias/x" }],
    ["public family page", { url: "https://app.example.test/familias/abc" }],
    ["invalid URL", { url: "nope" }],
  ])("rejects %s", (_name, override) => {
    expect(isCacheable({ ...base, ...override })).toBe(false);
  });

  test("a harmless query string is cacheable", () => {
    expect(isCacheable({ ...base, url: "https://app.example.test/equipos/t1?tab=2" })).toBe(true);
  });

  test("a team page whose name merely starts with familias is still cacheable", () => {
    expect(isCacheable({ ...base, url: "https://app.example.test/equipos/t1/familiasx" })).toBe(true);
    expect(isCacheable({ ...base, url: "https://app.example.test/equipos/t1/partidos" })).toBe(true);
  });

  test("/administrador is not /admin", () => {
    expect(isCacheable({ ...base, url: "https://app.example.test/administrador" })).toBe(true);
  });
});
