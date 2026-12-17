import { POSITIONS, type PlayerId, type Position } from "@/domain/player";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateId, validateName } from "@/domain/shared/text-fields";

export type FormationId = string;
export type SlotId = string;

/** One player placed in one formation slot of a lineup. */
export interface LineupSlot {
  readonly slotId: SlotId;
  readonly playerId: PlayerId;
}

/** A place on the pitch: a role plus normalized coordinates (y = 1 is the own goal, x runs left to right). */
export interface FormationSlot {
  readonly id: SlotId;
  readonly role: Position;
  readonly x: number;
  readonly y: number;
}

export interface Formation {
  readonly id: FormationId;
  readonly name: string;
  readonly playersOnField: number;
  readonly slots: readonly FormationSlot[];
}

const isPosition = (value: unknown): value is Position =>
  typeof value === "string" && (POSITIONS as readonly string[]).includes(value);

const isUnitCoordinate = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

interface SlotCheck {
  readonly slot?: FormationSlot;
  readonly errors: FieldError[];
}

/** Validates one slot; `seenIds` and `goalkeepers` carry the cross-slot state (duplicates, GK count). */
function checkSlot(raw: unknown, index: number, seenIds: Set<SlotId>, goalkeepers: { count: number }): SlotCheck {
  const input = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Record<keyof FormationSlot, unknown>>;
  const errors: FieldError[] = [];
  const id = validateId("slots.id", input.id, errors);
  if (id !== undefined) {
    if (seenIds.has(id)) errors.push({ field: "slots.id", code: "duplicate" });
    seenIds.add(id);
  }
  const roleValid = isPosition(input.role);
  if (!roleValid) errors.push({ field: "slots.role", code: "out-of-range" });
  else if (input.role === "GK" && ++goalkeepers.count > 1) errors.push({ field: "slots.role", code: "duplicate" });
  if (!isUnitCoordinate(input.x)) errors.push({ field: "slots.x", code: "out-of-range", min: 0, max: 1 });
  if (!isUnitCoordinate(input.y)) errors.push({ field: "slots.y", code: "out-of-range", min: 0, max: 1 });
  const indexed = errors.map((error) => ({ ...error, index }));
  if (indexed.length > 0) return { errors: indexed };
  return { slot: { id: id as SlotId, role: input.role as Position, x: input.x as number, y: input.y as number }, errors: [] };
}

/**
 * Validates a formation against the expected number of players on the pitch: slot count, exactly one goalkeeper,
 * valid roles, unique slot ids and coordinates in [0, 1]. Every violation is collected; slot errors carry `index`.
 */
export function validateFormation(formation: unknown, playersOnField: number): Result<Formation, FieldError[]> {
  const input = (typeof formation === "object" && formation !== null ? formation : undefined) as
    | Partial<Record<keyof Formation, unknown>>
    | undefined;
  if (input === undefined || !Array.isArray(input.slots)) return err([{ field: "slots", code: "required" }]);
  const errors: FieldError[] = [];
  const id = validateId("id", input.id, errors);
  const name = validateName("name", input.name, errors);
  if (input.playersOnField !== playersOnField) errors.push({ field: "playersOnField", code: "mismatch" });
  if (input.slots.length !== playersOnField) {
    errors.push({ field: "slots", code: "out-of-range", min: playersOnField, max: playersOnField });
  }
  const seenIds = new Set<SlotId>();
  const goalkeepers = { count: 0 };
  const slots: FormationSlot[] = [];
  input.slots.forEach((raw: unknown, index: number) => {
    const checked = checkSlot(raw, index, seenIds, goalkeepers);
    errors.push(...checked.errors);
    if (checked.slot) slots.push(checked.slot);
  });
  if (goalkeepers.count === 0) errors.push({ field: "slots.role", code: "required" });
  if (errors.length > 0) return err(errors);
  return ok({ id: id as FormationId, name: name as string, playersOnField, slots });
}
