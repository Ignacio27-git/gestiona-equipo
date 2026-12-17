import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as formation from "@/domain/formation";

describe("formation public entry", () => {
  it.each(["formationsFor", "defaultFormationFor", "findFormation", "remapToFormation", "remapLayout", "validateFormation", "suggestedSlots"])(
    "exports the function %s",
    (name) => {
      expect(typeof (formation as Record<string, unknown>)[name]).toBe("function");
    },
  );

  it("exports the catalog", () => {
    expect(formation.FORMATIONS).toHaveLength(17);
  });

  it("exports exactly the documented runtime names", () => {
    expect(Object.keys(formation).sort()).toEqual(
      ["FORMATIONS", "defaultFormationFor", "findFormation", "formationsFor", "remapLayout", "remapToFormation", "suggestedSlots", "validateFormation"].sort(),
    );
  });

  it("works end to end through the entry point", () => {
    const base = formation.defaultFormationFor(7);
    if (!base) throw new Error("expected a default");
    expect(formation.validateFormation(base, 7)).toEqual({ ok: true, value: base });
    expect(formation.suggestedSlots(base, "GK").map((slot) => slot.id)).toEqual(["gk"]);
  });
});

describe("formation purity", () => {
  const dir = join(process.cwd(), "src", "domain", "formation");
  const sources = readdirSync(dir)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => [file, readFileSync(join(dir, file), "utf8")] as const);

  it("scans the module sources", () => {
    expect(sources.map(([file]) => file).sort()).toEqual(["catalog.ts", "formation.ts", "index.ts", "remap.ts", "suggest.ts"]);
  });

  it.each(sources)("%s imports no framework", (_file, text) => {
    expect(text).not.toMatch(/from\s+["'](react|next|@supabase|dexie|idb)/);
  });

  it.each(sources)("%s uses no clock, timer or random API", (_file, text) => {
    expect(text).not.toMatch(/Date|performance\.|setTimeout|setInterval|Math\.random/);
  });
});
