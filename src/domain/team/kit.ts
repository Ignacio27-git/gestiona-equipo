import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateId, validateName } from "@/domain/shared/text-fields";
import type { Team } from "./team";

export type KitId = string;

export interface Kit {
  readonly id: KitId;
  readonly name: string;
}

const nameKey = (name: string): string => name.toLowerCase();

/**
 * Validates a kit list: at least one kit, trimmed ids and names, ids unique
 * and names unique case-insensitively. Every error carries the kit `index`.
 */
export function validateKits(kits: unknown): Result<Kit[], FieldError[]> {
  if (!Array.isArray(kits) || kits.length === 0) return err([{ field: "kits", code: "required" }]);
  const errors: FieldError[] = [];
  const valid: Kit[] = [];
  const ids = new Set<KitId>();
  const names = new Set<string>();
  kits.forEach((raw: unknown, index) => {
    const input = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Kit>;
    const own: FieldError[] = [];
    const id = validateId("kits.id", input.id, own);
    const name = validateName("kits.name", input.name, own);
    if (id !== undefined && ids.has(id)) own.push({ field: "kits.id", code: "duplicate" });
    if (name !== undefined && names.has(nameKey(name))) own.push({ field: "kits.name", code: "duplicate" });
    errors.push(...own.map((error) => ({ ...error, index })));
    if (id !== undefined) ids.add(id);
    if (name !== undefined) names.add(nameKey(name));
    if (own.length === 0) valid.push({ id: id as KitId, name: name as string });
  });
  return errors.length > 0 ? err(errors) : ok(valid);
}

/** Appends a kit; its errors carry `kitId` (when the id is valid) instead of an index. */
export function addKit(team: Team, kit: Kit): Result<Team, FieldError[]> {
  const last = team.kits.length;
  const result = validateKits([...team.kits, kit]);
  if (result.ok) return ok({ ...team, kits: result.value });
  const kitId = typeof kit?.id === "string" && kit.id.trim() !== "" ? kit.id.trim() : undefined;
  const own = result.error
    .filter((error) => error.index === last)
    .map(({ field, code, min, max }): FieldError => {
      const error: FieldError = { field, code, ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
      return kitId === undefined ? error : { ...error, kitId };
    });
  return err(own);
}

function findKit(team: Team, kitId: KitId): Kit | undefined {
  return team.kits.find((kit) => kit.id === kitId);
}

const unknownKit = (kitId: KitId): FieldError[] => [{ field: "kitId", code: "unknown-kit", kitId }];

/** Renames a kit; the id never changes and the kit being renamed is excluded from the duplicate check. */
export function renameKit(team: Team, kitId: KitId, name: string): Result<Team, FieldError[]> {
  if (!findKit(team, kitId)) return err(unknownKit(kitId));
  const errors: FieldError[] = [];
  const validName = validateName("kits.name", name, errors);
  if (validName !== undefined) {
    const taken = team.kits.some((kit) => kit.id !== kitId && nameKey(kit.name) === nameKey(validName));
    if (taken) errors.push({ field: "kits.name", code: "duplicate" });
  }
  if (errors.length > 0) return err(errors.map((error) => ({ ...error, kitId })));
  const kits = team.kits.map((kit) => (kit.id === kitId ? { id: kit.id, name: validName as string } : kit));
  return ok({ ...team, kits });
}

/**
 * Archives a kit: it leaves the team's active kits (the domain only knows active kits; the archive itself is
 * a persistence lifecycle). A team always keeps at least one active kit.
 */
export function archiveKit(team: Team, kitId: KitId): Result<Team, FieldError[]> {
  if (!findKit(team, kitId)) return err(unknownKit(kitId));
  if (team.kits.length === 1) return err([{ field: "kits", code: "out-of-range", min: 1 }]);
  return ok({ ...team, kits: team.kits.filter((kit) => kit.id !== kitId) });
}
