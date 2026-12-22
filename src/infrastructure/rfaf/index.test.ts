// @vitest-environment node
import { describe, expect, expectTypeOf, test } from "vitest";

import * as rfaf from "./index";
import type { RfafTraceEvent } from "./index";

describe("public entry of the RFAF adapter (TI-1 S2)", () => {
  test("exports only factories and configuration, never parsers or raw row types", () => {
    expect(Object.keys(rfaf).sort()).toEqual([
      "RFAF_ANONYMIZE_CONFIG",
      "SEED_PAGES",
      "captureSeedPages",
      "createAnonymizer",
      "createFixtureFetch",
      "createRfafTeamImporter",
      "rfafSourceValidator",
    ]);
  });

  test("exposes the trace event type to the composition without adding a runtime export", () => {
    expectTypeOf<RfafTraceEvent["kind"]>().toEqualTypeOf<"hop" | "transport" | "parse">();
    expect("RfafTraceEvent" in rfaf).toBe(false);
  });
});
