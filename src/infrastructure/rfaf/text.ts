// Small text helpers shared by the parsers and the mapper. Pure functions, no clock or locale.

/** Collapses every kind of whitespace (non-breaking spaces included) and trims. */
export function cleanText(text: string): string {
  return text.replace(/[\s ]+/g, " ").trim();
}

/** Comparison key for names: no case, no accents, straight quotes, single spaces. */
export function normalizeName(name: string): string {
  return cleanText(name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .toLowerCase();
}
