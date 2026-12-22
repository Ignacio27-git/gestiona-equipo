// @vitest-environment node
import { describe, expect, test } from "vitest";

import nextConfig from "../../next.config";

type Rule = Record<string, unknown> & { source: string; destination: string; permanent: boolean };

async function rules(): Promise<Rule[]> {
  return ((await nextConfig.redirects?.()) ?? []) as Rule[];
}

// Next 16 docs (redirects.md): `permanent: false` answers 307 and "any query values provided in the request will be
// passed through to the redirect destination", so `/?a=1` lands on `/equipos?a=1` without extra configuration.
describe("root redirect (R1, R3)", () => {
  test("the root path is the only redirect and it is a temporary one to my teams", async () => {
    expect(await rules()).toEqual([{ source: "/", destination: "/equipos", permanent: false }]);
  });

  test("no statusCode override and no has/missing restriction, so every root request is redirected with its query", async () => {
    const [rule] = await rules();
    expect(rule).toBeDefined();
    expect(rule).not.toHaveProperty("statusCode");
    expect(rule).not.toHaveProperty("has");
    expect(rule).not.toHaveProperty("missing");
  });
});
