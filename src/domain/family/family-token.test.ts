import { describe, expect, it } from "vitest";

import { isFamilyToken, TOKEN_HASH_PATTERN } from "./family-token";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

describe("isFamilyToken", () => {
  it("accepts a 43-character base64url string (S-FL-11)", () => {
    expect(TOKEN).toHaveLength(43);
    expect(isFamilyToken(TOKEN)).toBe(true);
    expect(isFamilyToken("-".repeat(43))).toBe(true);
    expect(isFamilyToken("_".repeat(43))).toBe(true);
  });

  it("rejects a token that is too short or too long (S-FC-7)", () => {
    expect(isFamilyToken("abc")).toBe(false);
    expect(isFamilyToken(TOKEN.slice(1))).toBe(false);
    expect(isFamilyToken(`${TOKEN}a`)).toBe(false);
    expect(isFamilyToken("a".repeat(500))).toBe(false);
  });

  it("rejects characters outside the base64url alphabet, padding and whitespace included (S-FC-7)", () => {
    expect(isFamilyToken(`${TOKEN.slice(0, 42)}+`)).toBe(false);
    expect(isFamilyToken(`${TOKEN.slice(0, 42)}/`)).toBe(false);
    expect(isFamilyToken(`${TOKEN.slice(0, 42)}=`)).toBe(false);
    expect(isFamilyToken(`${TOKEN.slice(0, 42)} `)).toBe(false);
    expect(isFamilyToken(`${TOKEN}\n`)).toBe(false);
  });

  it("rejects anything that is not a string", () => {
    expect(isFamilyToken(undefined)).toBe(false);
    expect(isFamilyToken(null)).toBe(false);
    expect(isFamilyToken(12345)).toBe(false);
    expect(isFamilyToken(["a".repeat(43)])).toBe(false);
  });
});

describe("TOKEN_HASH_PATTERN", () => {
  it("matches a lowercase hex SHA-256 digest only", () => {
    expect(TOKEN_HASH_PATTERN.test("a".repeat(64))).toBe(true);
    expect(TOKEN_HASH_PATTERN.test("0123456789abcdef".repeat(4))).toBe(true);
    expect(TOKEN_HASH_PATTERN.test("A".repeat(64))).toBe(false);
    expect(TOKEN_HASH_PATTERN.test("a".repeat(63))).toBe(false);
    expect(TOKEN_HASH_PATTERN.test(`${"a".repeat(64)}\n`)).toBe(false);
  });
});
