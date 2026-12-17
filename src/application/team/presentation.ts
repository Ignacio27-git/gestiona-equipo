/**
 * Runtime values the UI needs from the domain. The UI imports only types from `@/domain` (lint rule), so
 * the few constants it renders come through this module (closes D-24).
 */
export { POSITIONS, SHIRT_NUMBER_BOUNDS, SORT_MODES, type Position, type SortMode } from "@/domain/player";
export { FORMAT_BOUNDS, PLAYERS_ON_FIELD_OPTIONS } from "@/domain/team";
export { NAME_MAX_LENGTH } from "@/domain/shared/text-fields";
export { COMPETITION_MAX_LENGTH, ROUND_BOUNDS } from "@/domain/match";
export { defaultFormationFor, findFormation, FORMATIONS, formationsFor, remapLayout, remapToFormation } from "@/domain/formation";
