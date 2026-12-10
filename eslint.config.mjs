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

const layer = (name, message) => ({
  group: [`@/${name}`, `@/${name}/**`],
  message,
});

// Flat config does not merge rule options across overrides, so each layer
// declares its full pattern list. Layer folders are disjoint: one override per file.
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

const CLOCK_MESSAGE = "The domain has no clock: receive instants as data (D-04, D-11).";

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
    ],
  ),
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
    ],
  ),
  restrictImports(
    ["src/infrastructure/**"],
    [
      NO_PARENT_RELATIVE,
      {
        group: ["react", "react/*", "react-dom", "react-dom/*"],
        message: "Infrastructure has no UI.",
      },
      layer("app", "Infrastructure must not depend on the UI layer."),
      RFAF_INTERNALS,
    ],
  ),
  restrictImports(["scripts/**"], [UI_LIBRARIES, RFAF_INTERNALS]),
  restrictImports(
    ["src/app/**"],
    [
      NO_PARENT_RELATIVE,
      layer("infrastructure", "Composition goes through application, not adapters."),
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
  ]),
]);

export default eslintConfig;
