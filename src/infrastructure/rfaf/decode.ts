// The RFAF site is served as ISO-8859-15 (D-06). Node 22 ships full ICU, so
// TextDecoder supports it; encoding is not provided by the platform, hence the table.

const DECODER_LABEL = "iso-8859-15";

/** Code points where ISO-8859-15 differs from ISO-8859-1, keyed by byte. */
const LATIN9_DIFFERENCES: ReadonlyMap<number, number> = new Map([
  [0xa4, 0x20ac],
  [0xa6, 0x0160],
  [0xa8, 0x0161],
  [0xb4, 0x017d],
  [0xb8, 0x017e],
  [0xbc, 0x0152],
  [0xbd, 0x0153],
  [0xbe, 0x0178],
]);

const ENCODE_TABLE: ReadonlyMap<number, number> = (() => {
  const table = new Map<number, number>();
  for (let byte = 0; byte <= 0xff; byte += 1) {
    if (!LATIN9_DIFFERENCES.has(byte)) table.set(byte, byte);
  }
  for (const [byte, codePoint] of LATIN9_DIFFERENCES) table.set(codePoint, byte);
  return table;
})();

export function decodeLatin9(bytes: ArrayBuffer | Uint8Array): string {
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(DECODER_LABEL);
  } catch {
    throw new Error("This runtime cannot decode ISO-8859-15 (Node 22 with full ICU is required).");
  }
  return decoder.decode(bytes);
}

export function encodeLatin9(text: string): Uint8Array {
  const characters = [...text];
  const bytes = new Uint8Array(characters.length);
  characters.forEach((character, index) => {
    const byte = ENCODE_TABLE.get(character.codePointAt(0) ?? -1);
    if (byte === undefined) {
      throw new Error(`Character U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase()} cannot be encoded as ISO-8859-15.`);
    }
    bytes[index] = byte;
  });
  return bytes;
}
