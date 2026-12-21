import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const NO_PARENT_RELATIVE = {
  group: ["../**", ".."],
  message: 'Use the "@/" alias to cross folders; "./" is only for the same folder.',
};

const UI_LIBRARIES = {
  group: ["react", "react/*", "react-dom", "react-dom/*", "next", "next/*"],
  message: "This layer must not depend on UI frameworks.",
};

const STORAGE_SDKS = {
  group: ["@supabase/*", "dexie", "dexie/*", "idb"],
  message: "Storage SDKs belong to src/infrastructure.",
};

// jsPDF is heavy: only the pdf adapter touches it, and only through import() so it stays out of the initial bundle.
const PDF_LIBRARIES = ["jspdf", "jspdf/*", "jspdf-autotable", "jspdf-autotable/*"];

const PDF_LIBRARY_BAN = {
  group: PDF_LIBRARIES,
  message: "jsPDF belongs to src/infrastructure/pdf; the other layers reach it through its public entry.",
};

const layer = (name, message) => ({
  group: [`@/${name}`, `@/${name}/**`],
  message,
});

// Flat config does not merge rule options across overrides, so each layer
// declares its full pattern list. Layer folders are disjoint, except application/access, which narrows
// application: the last matching override wins, so its blocks come after the application ones.
const restrictImports = (files, patterns) => ({
  files,
  rules: {
    "no-restricted-imports": "off",
    "@typescript-eslint/no-restricted-imports": ["error", { patterns }],
  },
});

const RFAF_INTERNALS = {
  group: ["@/infrastructure/rfaf/**"],
  message: 'Use the public entry "@/infrastructure/rfaf"; the adapter internals stay private (D-06).',
};

const COMPOSITION_ONLY_FOR_UI = "Only the app layer and the proxy reach composition.";

const ACCESS_NOT_IMPORTER = "Access does not depend on the importer.";

const GET_SESSION_MESSAGE =
  "getSession() is not trusted on the server (cookies can be forged): use getClaims() or getUser() (D-25).";

const GET_SESSION_RULE = {
  selector: "CallExpression[callee.property.name='getSession']",
  message: GET_SESSION_MESSAGE,
};

const CLOCK_MESSAGE = "The domain has no clock: receive instants as data (D-04, D-11).";

const INFRASTRUCTURE_PATTERNS = [
  NO_PARENT_RELATIVE,
  {
    group: ["react", "react/*", "react-dom", "react-dom/*"],
    message: "Infrastructure has no UI.",
  },
  layer("app", "Infrastructure must not depend on the UI layer."),
  layer("composition", COMPOSITION_ONLY_FOR_UI),
  RFAF_INTERNALS,
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  restrictImports(
    ["src/domain/**"],
    [
      NO_PARENT_RELATIVE,
      UI_LIBRARIES,
      STORAGE_SDKS,
      layer("application", "The domain depends on nothing else."),
      layer("infrastructure", "The domain depends on nothing else."),
      layer("app", "The domain depends on nothing else."),
      layer("composition", "The domain depends on nothing else."),
      PDF_LIBRARY_BAN,
    ],
  ),
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", GET_SESSION_RULE] },
  },
  {
    files: ["src/domain/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: CLOCK_MESSAGE,
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: CLOCK_MESSAGE,
        },
        GET_SESSION_RULE,
      ],
    },
  },
  restrictImports(
    ["src/application/**"],
    [
      NO_PARENT_RELATIVE,
      UI_LIBRARIES,
      STORAGE_SDKS,
      layer("infrastructure", "Application reaches adapters through ports."),
      layer("app", "Application must not depend on the UI layer."),
      layer("composition", COMPOSITION_ONLY_FOR_UI),
      PDF_LIBRARY_BAN,
    ],
  ),
  // Tests may wire the in-memory adapter to exercise use cases (D-33); real adapters stay off limits.
  restrictImports(
    ["src/application/**/*.test.ts"],
    [
      NO_PARENT_RELATIVE,
      UI_LIBRARIES,
      STORAGE_SDKS,
      {
        regex: "^@/infrastructure(?!/memory(/|$))",
        message: "Application tests may only use the in-memory adapter.",
      },
      layer("app", "Application must not depend on the UI layer."),
      layer("composition", COMPOSITION_ONLY_FOR_UI),
      PDF_LIBRARY_BAN,
    ],
  ),
  // The access kernel is generic: the importer builds on it, never the other way round (RTO-10).
  restrictImports(
    ["src/application/access/**"],
    [
      NO_PARENT_RELATIVE,
      UI_LIBRARIES,
      STORAGE_SDKS,
      layer("infrastructure", "Application reaches adapters through ports."),
      layer("app", "Application must not depend on the UI layer."),
      layer("composition", COMPOSITION_ONLY_FOR_UI),
      layer("application/importer", ACCESS_NOT_IMPORTER),
      PDF_LIBRARY_BAN,
    ],
  ),
  restrictImports(
    ["src/application/access/**/*.test.ts"],
    [
      NO_PARENT_RELATIVE,
      UI_LIBRARIES,
      STORAGE_SDKS,
      {
        regex: "^@/infrastructure(?!/memory(/|$))",
        message: "Application tests may only use the in-memory adapter.",
      },
      layer("app", "Application must not depend on the UI layer."),
      layer("composition", COMPOSITION_ONLY_FOR_UI),
      layer("application/importer", ACCESS_NOT_IMPORTER),
      PDF_LIBRARY_BAN,
    ],
  ),
  restrictImports(["src/infrastructure/**"], [...INFRASTRUCTURE_PATTERNS, PDF_LIBRARY_BAN]),
  // The pdf adapter may name the library's types but loads its code with import() only (no static value import).
  restrictImports(
    ["src/infrastructure/pdf/**"],
    [
      ...INFRASTRUCTURE_PATTERNS,
      {
        group: PDF_LIBRARIES,
        message: "Load jsPDF on demand with import() so it stays out of the initial bundle; only its types may be imported.",
        allowTypeImports: true,
      },
    ],
  ),
  // The service worker bundle runs in a worker scope with no app around it: it takes its policy from
  // application/pwa and nothing else (tests and the fake environment keep their tooling).
  {
    files: ["src/infrastructure/pwa/**"],
    ignores: ["src/infrastructure/pwa/**/*.test.ts", "src/infrastructure/pwa/fake-environment.ts"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_PARENT_RELATIVE,
            {
              regex: "^(?!@/application/pwa(/|$)|@/infrastructure/pwa(/|$)|\\./)",
              message: "Service worker code may only import @/application/pwa and its own folder.",
            },
          ],
        },
      ],
    },
  },
  // Composition wires adapters into use cases for the app layer; it may use next/headers but no UI and no SDKs.
  restrictImports(
    ["src/composition/**"],
    [
      NO_PARENT_RELATIVE,
      {
        group: ["react", "react/*", "react-dom", "react-dom/*"],
        message: "Composition has no UI.",
      },
      STORAGE_SDKS,
      layer("app", "Composition must not depend on the UI layer."),
      RFAF_INTERNALS,
      PDF_LIBRARY_BAN,
    ],
  ),
  restrictImports(["scripts/**"], [UI_LIBRARIES, RFAF_INTERNALS]),
  // The proxy is routing code: same boundaries as the UI layer (optimistic redirects only, AS-4).
  restrictImports(
    ["src/app/**", "src/proxy.ts"],
    [
      NO_PARENT_RELATIVE,
      STORAGE_SDKS,
      // The one adapter the browser may reach is the pdf one, through its public entry (D-40): it renders on the client.
      {
        regex: "^@/infrastructure(?!/pdf$)",
        message: "Composition goes through application, not adapters.",
      },
      PDF_LIBRARY_BAN,
      { ...layer("domain", "The UI uses domain types only."), allowTypeImports: true },
    ],
  ),
  // The local store composition is the one app folder that may name the IndexedDB adapter, and only through its public
  // entry: types are fine, the code is loaded with import() (which this rule does not see, so a test scans for it) to
  // keep Dexie out of the server render and the initial bundle (D-49).
  restrictImports(
    ["src/app/_local-store/**"],
    [
      NO_PARENT_RELATIVE,
      STORAGE_SDKS,
      // The entry comes first: the rule reports the first pattern that matches, and only the entry itself may be a type import.
      {
        regex: "^@/infrastructure/local-store$",
        message: "Load the IndexedDB adapter with import() so it stays off the server and out of the initial bundle (D-49).",
        allowTypeImports: true,
      },
      {
        regex: "^@/infrastructure(?!/pdf$)",
        message: "Composition goes through application, not adapters; the local store has no other adapter.",
      },
      PDF_LIBRARY_BAN,
      { ...layer("domain", "The UI uses domain types only."), allowTypeImports: true },
    ],
  ),
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "blob-report/**",
    // Generated by scripts/build-sw.ts and checked for drift by its test.
    "public/sw.js",
  ]),
]);

export default eslintConfig;
