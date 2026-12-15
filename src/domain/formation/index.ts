export type { ErrorCode, FieldError, FieldPath } from "@/domain/shared/field-error";
export { defaultFormationFor, FORMATIONS, formationsFor } from "./catalog";
export {
  validateFormation,
  type Formation,
  type FormationId,
  type FormationSlot,
  type SlotId,
} from "./formation";
export { suggestedSlots } from "./suggest";
