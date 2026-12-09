import type { AnonymizeConfig } from "./anonymize";

// Selectors come from the live pages captured on 2026-12-09 (NFG_VisEquipos team page).
// The team page lists people in three single-column tables: players (`table-hover`), then
// technicians and delegates (same `table-bordered` class). The calendar tables have neither
// `table-bordered` nor a person, so these selectors never match there. Players are listed
// first, so a person who is also listed as staff keeps the player placeholder.
// Referees do not appear on the two pages in scope (D-28); add a selector when a page shows them.
export const RFAF_ANONYMIZE_CONFIG: AnonymizeConfig = {
  personSelectors: [
    { selector: "table.table-hover.table-bordered td", kind: "player" },
    { selector: "table.table-bordered td", kind: "staff" },
  ],
  personIdParams: [],
  sessionParams: ["jsessionid", "phpsessid", "sid"],
  redactions: [
    // Private emails (the institutional @rfaf.es address stays) and Spanish phone numbers.
    { pattern: /[\w.+-]+@(?!rfaf\.es\b)[\w-]+(?:\.[\w-]+)+/gi, replacement: "contact@example.test" },
    { pattern: /(?<![\d=])[6-9]\d{8}(?!\d)/g, replacement: "600000000" },
    // The correspondence address of the team contact.
    { pattern: /(<strong>Domicilio:<\/strong>)[^<]*/g, replacement: "$1 Calle Ficticia, 1" },
  ],
};
