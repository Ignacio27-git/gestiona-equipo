// @vitest-environment node
import { describe, expect, test } from "vitest";

import { decodeLatin9, encodeLatin9 } from "./decode";

describe("latin9 decoding (RP-8)", () => {
  test("S1 0xA4 decodes to the euro sign, distinguishing -15 from -1", () => {
    expect(decodeLatin9(Uint8Array.from([0xe1, 0xf1, 0xa4, 0xf3]))).toBe("áñ€ó");
  });

  test("S2 the eight latin9 specific letters decode", () => {
    const bytes = Uint8Array.from([0xa6, 0xa8, 0xb4, 0xb8, 0xbc, 0xbd, 0xbe]);
    expect(decodeLatin9(bytes)).toBe("ŠšŽžŒœŸ");
  });

  test("accepts an ArrayBuffer as returned by response.arrayBuffer()", () => {
    expect(decodeLatin9(Uint8Array.from([0xd1, 0x61]).buffer)).toBe("Ña");
  });
});

describe("latin9 encoding", () => {
  test("round trips accents, enye and the euro sign", () => {
    const text = "Zacarías Ñúñez € ÁÉÍÓÚ üÜ ŠšŽž ŒœŸ";
    const bytes = encodeLatin9(text);
    expect(bytes.length).toBe([...text].length);
    expect(decodeLatin9(bytes)).toBe(text);
  });

  test("encodes to the exact latin9 bytes", () => {
    expect([...encodeLatin9("Ñ€a")]).toEqual([0xd1, 0xa4, 0x61]);
  });

  test("RP-8 throws on a character latin9 cannot represent", () => {
    expect(() => encodeLatin9("ok 中")).toThrow(/cannot be encoded/);
  });

  test("throws on latin1 characters that latin9 replaced (currency sign)", () => {
    expect(() => encodeLatin9("¤")).toThrow(/cannot be encoded/);
  });
});
