export type { ErrorCode, FieldError, FieldPath } from "@/domain/shared/field-error";
export { defaultFormationFor, findFormation, FORMATIONS, formationsFor } from "./catalog";
export {
  validateFormation,
  type Formation,
  type FormationId,
  type FormationSlot,
  type LineupSlot,
  type SlotId,
} from "./formation";
export { remapLayout, remapToFormation, type RemapPlayer, type RemapResult } from "./remap";
export { suggestedSlots } from "./suggest";
