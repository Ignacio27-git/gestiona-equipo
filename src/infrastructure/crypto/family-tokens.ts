import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { FamilyTokens } from "@/application/family/ports";

const TOKEN_BYTES = 32;

/**
 * The real `FamilyTokens` (FL-4, FL-5): 32 bytes from the operating system's CSPRNG as base64url (43 characters),
 * and the SHA-256 digest of a token as lowercase hex. Only that digest is ever stored; the plaintext token lives in
 * one POST response and the coach's clipboard.
 */
export function createFamilyTokens(): FamilyTokens {
  return {
    issue: () => randomBytes(TOKEN_BYTES).toString("base64url"),
    hash: (token) => createHash("sha256").update(token, "utf8").digest("hex"),
  };
}
