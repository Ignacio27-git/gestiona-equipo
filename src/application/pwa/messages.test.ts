import { describe, expect, test } from "vitest";

import { parseSwMessage } from "@/application/pwa/messages";

const MATCH = "/equipos/t1/partidos/m1";

describe("parseSwMessage", () => {
  test("accepts a purge", () => {
    expect(parseSwMessage({ type: "ge:purge" })).toEqual({ type: "ge:purge" });
  });

  test("accepts a warm request with up to two page URLs", () => {
    const urls = [`${MATCH}/directo`, `${MATCH}/alineacion`];
    expect(parseSwMessage({ type: "ge:warm", urls })).toEqual({ type: "ge:warm", urls });
    expect(parseSwMessage({ type: "ge:warm", urls: [`${MATCH}/directo`] })).toEqual({
      type: "ge:warm",
      urls: [`${MATCH}/directo`],
    });
  });

  test.each<[string, unknown]>([
    ["undefined", undefined],
    ["null", null],
    ["a string", "ge:purge"],
    ["an array", []],
    ["an unknown type", { type: "ge:other" }],
    ["warm without urls", { type: "ge:warm" }],
    ["warm with no urls", { type: "ge:warm", urls: [] }],
    ["warm with three urls", { type: "ge:warm", urls: ["/equipos/a", "/equipos/b", "/equipos/c"] }],
    ["warm with a non-string", { type: "ge:warm", urls: [3] }],
    ["warm with a non-page url", { type: "ge:warm", urls: ["/admin/rfaf"] }],
    ["warm with a static url", { type: "ge:warm", urls: ["/_next/static/chunks/x.js"] }],
    ["warm with a cross-origin url", { type: "ge:warm", urls: ["https://evil.example.test/equipos/t1"] }],
    ["warm with an rsc url", { type: "ge:warm", urls: ["/equipos/t1?_rsc=1"] }],
  ])("returns null for %s", (_name, garbage) => {
    expect(parseSwMessage(garbage)).toBeNull();
  });
});
