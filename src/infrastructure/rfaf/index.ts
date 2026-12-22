// Public entry of the RFAF adapter: factories and types only (D-04, D-06).
// Nothing else in this folder may be imported from outside it.
export { createAnonymizer } from "./anonymize";
export type { AnonymizeConfig, Anonymizer, PersonSelector } from "./anonymize";
export { RFAF_ANONYMIZE_CONFIG } from "./anonymize-config";
export { SEED_PAGES, captureSeedPages } from "./seed-pages";
export type { SeedPage } from "./seed-pages";
export { createRfafTeamImporter } from "./adapter";
export type { RfafTeamImporter, RfafTeamImporterDeps } from "./adapter";
export { createFixtureFetch } from "./fixture-fetch";
export { rfafSourceValidator } from "./source";
export type { RfafTraceEvent } from "./trace";
