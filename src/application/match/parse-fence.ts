import { parseUuid } from "@/application/access/admin-guard";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";

import type { RecordingFence } from "./recording-claim";

/**
 * Reads the claim token a client sends (MRC-5). `undefined` is no fence at all (a match nobody claimed, S47.2);
 * anything present must be a well-formed `{deviceId, epoch}` and only those two fields are kept.
 */
export function parseRecordingFence(input: unknown): Result<RecordingFence | null, FieldError[]> {
  if (input === undefined) return ok(null);
  const fields = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const deviceId = parseUuid(fields.deviceId);
  if (deviceId === null) return err([{ field: "deviceId", code: "required" }]);
  const { epoch } = fields;
  if (typeof epoch !== "number" || !Number.isSafeInteger(epoch) || epoch < 0) return err([{ field: "epoch", code: "not-integer" }]);
  return ok({ deviceId, epoch });
}
