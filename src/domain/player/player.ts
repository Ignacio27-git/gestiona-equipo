import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateId, validateName } from "@/domain/shared/text-fields";
import type { KitId, Team, TeamId } from "@/domain/team";
import { validatePosition, type Position } from "./position";
import { validateShirtNumber } from "./shirt-number";

export type PlayerId = string;

/** Shirt number per kit: an absent key means the number is not set. */
export type ShirtNumbers = Readonly<Record<KitId, number>>;

export interface Player {
  readonly id: PlayerId;
  readonly teamId: TeamId;
  readonly name: string;
  readonly shirtNumbers: ShirtNumbers;
  /** Optional: an absent key means the player has no position. */
  readonly position?: Position;
}

function hasKit(team: Team, kitId: KitId): boolean {
  return team.kits.some((kit) => kit.id === kitId);
}

function unknownKit(kitId: KitId): FieldError {
  return { field: "kitId", code: "unknown-kit", kitId };
}

/** Validates one kit's number; the kit id is checked against the team first. */
function checkKitNumber(team: Team, kitId: KitId, value: unknown, errors: FieldError[]): number | undefined {
  if (!hasKit(team, kitId)) {
    errors.push(unknownKit(kitId));
    return undefined;
  }
  const result = validateShirtNumber(value);
  if (!result.ok) {
    errors.push({ ...result.error, kitId });
    return undefined;
  }
  return result.value;
}

function checkNumbers(team: Team, input: unknown, errors: FieldError[]): ShirtNumbers {
  if (typeof input !== "object" || input === null) return {};
  const entries: [KitId, number][] = [];
  for (const [kitId, value] of Object.entries(input)) {
    const number = checkKitNumber(team, kitId, value, errors);
    if (number !== undefined) entries.push([kitId, number]);
  }
  return Object.fromEntries(entries);
}

export function createPlayer(
  team: Team,
  input: { id: PlayerId; name: string; shirtNumbers?: ShirtNumbers; position?: Position },
): Result<Player, FieldError[]> {
  const errors: FieldError[] = [];
  const id = validateId("id", input.id, errors);
  const name = validateName("name", input.name, errors);
  const position = checkPosition(input.position, errors);
  const shirtNumbers = checkNumbers(team, input.shirtNumbers, errors);
  if (errors.length > 0) return err(errors);
  const player = { id: id as PlayerId, teamId: team.id, name: name as string, shirtNumbers };
  return ok(position === undefined ? player : { ...player, position });
}

/** `undefined` means no position; anything else must be one of the four. */
function checkPosition(value: unknown, errors: FieldError[]): Position | undefined {
  if (value === undefined) return undefined;
  const result = validatePosition(value);
  if (!result.ok) {
    errors.push(result.error);
    return undefined;
  }
  return result.value;
}

/** Sets the position, or clears it when `undefined`; the key is removed, never set to undefined. */
export function setPosition(player: Player, position: Position | undefined): Result<Player, FieldError[]> {
  const errors: FieldError[] = [];
  const valid = checkPosition(position, errors);
  if (errors.length > 0) return err(errors);
  const base = { id: player.id, teamId: player.teamId, name: player.name, shirtNumbers: player.shirtNumbers };
  return ok(valid === undefined ? base : { ...base, position: valid });
}

export function renamePlayer(player: Player, name: string): Result<Player, FieldError[]> {
  const errors: FieldError[] = [];
  const validName = validateName("name", name, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...player, name: validName as string });
}

function checkBelongsTo(player: Player, team: Team, errors: FieldError[]): void {
  if (player.teamId !== team.id) errors.push({ field: "teamId", code: "mismatch" });
}

function withoutKit(numbers: ShirtNumbers, kitId: KitId): [KitId, number][] {
  return Object.entries(numbers).filter(([key]) => key !== kitId);
}

export function setShirtNumber(
  player: Player,
  team: Team,
  kitId: KitId,
  n: number,
): Result<Player, FieldError[]> {
  const errors: FieldError[] = [];
  checkBelongsTo(player, team, errors);
  const number = checkKitNumber(team, kitId, n, errors);
  if (errors.length > 0) return err(errors);
  const shirtNumbers = Object.fromEntries([...withoutKit(player.shirtNumbers, kitId), [kitId, number as number]]);
  return ok({ ...player, shirtNumbers });
}

export function clearShirtNumber(player: Player, team: Team, kitId: KitId): Result<Player, FieldError[]> {
  const errors: FieldError[] = [];
  checkBelongsTo(player, team, errors);
  if (!hasKit(team, kitId)) errors.push(unknownKit(kitId));
  if (errors.length > 0) return err(errors);
  return ok({ ...player, shirtNumbers: Object.fromEntries(withoutKit(player.shirtNumbers, kitId)) });
}
