import type { FamilyTokens } from "@/application/family/ports";

/**
 * Deterministic `FamilyTokens` for tests: tokens are well-formed (43 base64url characters) and distinct, and the
 * "hash" is a reversible-looking marker, never the token itself. The real adapter uses crypto and SHA-256.
 */
export function createFakeFamilyTokens(): FamilyTokens {
  let counter = 0;
  return {
    issue() {
      counter += 1;
      return String(counter).padStart(43, "T");
    },
    hash: (token) => `sha256:${token}`,
  };
}
