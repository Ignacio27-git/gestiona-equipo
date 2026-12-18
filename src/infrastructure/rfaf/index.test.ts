// @vitest-environment node
import { describe, expect, test } from "vitest";

import * as rfaf from "./index";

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
});
