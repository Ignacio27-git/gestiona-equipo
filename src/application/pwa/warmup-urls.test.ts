import { describe, expect, test } from "vitest";

import { warmupUrls } from "@/application/pwa/warmup-urls";

const MATCH = "/equipos/t1/partidos/m1";

describe("warmupUrls", () => {
  test("a match page warms the live console and the lineup", () => {
    expect(warmupUrls(MATCH)).toEqual([`${MATCH}/directo`, `${MATCH}/alineacion`]);
    expect(warmupUrls(`${MATCH}/`)).toEqual([`${MATCH}/directo`, `${MATCH}/alineacion`]);
  });

  test("the console and the lineup re-warm their own match", () => {
    expect(warmupUrls(`${MATCH}/directo`)).toEqual([`${MATCH}/directo`, `${MATCH}/alineacion`]);
    expect(warmupUrls(`${MATCH}/alineacion`)).toEqual([`${MATCH}/directo`, `${MATCH}/alineacion`]);
  });

  test.each(["/", "/equipos", "/equipos/t1", "/equipos/t1/partidos", "/equipos/t1/partidos/nuevo", `${MATCH}/other`, "/admin/rfaf"])(
    "%s warms nothing",
    (pathname) => {
      expect(warmupUrls(pathname)).toEqual([]);
    },
  );
});
