import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateId, validateName } from "@/domain/shared/text-fields";
import type { PlayerId } from "./player";
import { validateShirtNumber } from "./shirt-number";

/** Opaque id of the match a guest plays in; the Match model arrives in step 1.7. */
export type MatchId = string;

/** A guest plays one match only: no team, no kit, never promoted by this module. */
export interface GuestPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly matchId: MatchId;
  readonly shirtNumber?: number;
}

export function createGuest(input: {
  id: PlayerId;
  name: string;
  matchId: MatchId;
  shirtNumber?: number;
}): Result<GuestPlayer, FieldError[]> {
  const errors: FieldError[] = [];
  const id = validateId("id", input.id, errors);
  const name = validateName("name", input.name, errors);
  const matchId = validateId("matchId", input.matchId, errors);
  let shirtNumber: number | undefined;
  if (input.shirtNumber !== undefined) {
    const result = validateShirtNumber(input.shirtNumber);
    if (result.ok) shirtNumber = result.value;
    else errors.push(result.error);
  }
  if (errors.length > 0) return err(errors);
  const guest = { id: id as PlayerId, name: name as string, matchId: matchId as MatchId };
  return ok(shirtNumber === undefined ? guest : { ...guest, shirtNumber });
}

export function renameGuest(guest: GuestPlayer, name: string): Result<GuestPlayer, FieldError[]> {
  const errors: FieldError[] = [];
  const validName = validateName("name", name, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...guest, name: validName as string });
}

export function setGuestShirtNumber(guest: GuestPlayer, n: number): Result<GuestPlayer, FieldError[]> {
  const result = validateShirtNumber(n);
  if (!result.ok) return err([result.error]);
  return ok({ ...guest, shirtNumber: result.value });
}

export function clearGuestShirtNumber(guest: GuestPlayer): GuestPlayer {
  return { id: guest.id, name: guest.name, matchId: guest.matchId };
}
