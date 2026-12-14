import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";

/** Goalkeeper, defender, midfielder, forward: the optional position of a player (amends D-08). */
export const POSITIONS = ["GK", "DEF", "MID", "FWD"] as const;

export type Position = (typeof POSITIONS)[number];

export function validatePosition(value: unknown): Result<Position, FieldError> {
  if (typeof value === "string" && (POSITIONS as readonly string[]).includes(value)) {
    return ok(value as Position);
  }
  return err({ field: "position", code: "out-of-range" });
}
