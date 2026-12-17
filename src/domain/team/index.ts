export type { ErrorCode, FieldError, FieldPath } from "@/domain/shared/field-error";
export { addKit, archiveKit, renameKit, validateKits, type Kit, type KitId } from "./kit";
export {
  FORMAT_BOUNDS,
  PLAYERS_ON_FIELD_OPTIONS,
  validateMatchFormat,
  type MatchFormat,
  type SubstitutionLimit,
  type SubstitutionRules,
} from "./match-format";
export { FORMAT_PRESET_IDS, FORMAT_PRESETS, getFormatPreset, type FormatPresetId } from "./presets";
export { resolveMatchFormat, type MatchFormatOverride } from "./resolve-match-format";
export {
  changeTeamFormat,
  createTeam,
  renameTeam,
  TEAM_NAME_MAX_LENGTH,
  type Team,
  type TeamId,
} from "./team";
