// @vitest-environment node
import { describe, expect, it } from "vitest";

import { isFamilyToken, TOKEN_HASH_PATTERN } from "@/domain/family";

import { createFamilyTokens } from "./family-tokens";

describe("createFamilyTokens", () => {
  it("issues well-formed tokens (S-FL-11)", () => {
    const { issue } = createFamilyTokens();

    for (let i = 0; i < 20; i += 1) expect(isFamilyToken(issue())).toBe(true);
  });

  it("issues a different token every time (S-FL-11)", () => {
    const { issue } = createFamilyTokens();

    expect(new Set(Array.from({ length: 200 }, () => issue())).size).toBe(200);
  });

  it("hashes with SHA-256 as lowercase hex, matching the known vector", () => {
    const { hash } = createFamilyTokens();

    expect(hash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hash("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("hashes an issued token to a stored-form digest that differs from the token", () => {
    const { issue, hash } = createFamilyTokens();
    const token = issue();

    expect(TOKEN_HASH_PATTERN.test(hash(token))).toBe(true);
    expect(hash(token)).not.toContain(token);
    expect(hash(token)).toBe(hash(token));
    expect(hash(issue())).not.toBe(hash(token));
  });
});
