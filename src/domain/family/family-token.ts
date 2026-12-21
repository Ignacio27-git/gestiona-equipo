/** A family link token: 32 random bytes as base64url without padding (43 characters). Issued by an injected port. */
const FAMILY_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** The stored form of a token: its SHA-256 digest as 64 lowercase hex characters. */
export const TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/;

/**
 * Whether `value` has the shape of a family token. Shape only: the domain neither issues nor hashes tokens
 * (no node crypto, D-04), and a well-formed token may still be unknown or revoked.
 */
export function isFamilyToken(value: unknown): value is string {
  return typeof value === "string" && FAMILY_TOKEN_PATTERN.test(value);
}
