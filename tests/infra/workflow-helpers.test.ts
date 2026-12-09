// @vitest-environment node
import { describe, expect, test } from "vitest";

import {
  WORKFLOWS_DIR,
  WORKFLOW_PATH,
  listWorkflows,
  readWorkflow,
  secretNames,
  stepRunning,
} from "./helpers/workflow";

describe("workflow helpers (generalized)", () => {
  test("readWorkflow defaults to ci.yml and accepts a path", () => {
    expect(readWorkflow()).toBe(readWorkflow(WORKFLOW_PATH));
    expect(readWorkflow(WORKFLOW_PATH)).toContain("jobs:");
  });

  test("listWorkflows returns repo-relative yml paths in WORKFLOWS_DIR", () => {
    const files = listWorkflows();
    expect(files).toContain(WORKFLOW_PATH);
    for (const file of files) {
      expect(file.startsWith(`${WORKFLOWS_DIR}/`)).toBe(true);
      expect(file.endsWith(".yml")).toBe(true);
    }
  });

  test("stepRunning returns the step whose run starts with the prefix", () => {
    const text = [
      "    steps:",
      "      - run: pnpm install",
      "      - name: link",
      "        env:",
      "          TOKEN: ${{ secrets.A }}",
      "        run: pnpm exec supabase link",
      "      - run: pnpm test",
    ].join("\n");
    expect(stepRunning(text, "pnpm exec supabase link")).toContain("secrets.A");
    expect(stepRunning(text, "pnpm exec supabase link")).not.toContain("pnpm test");
    expect(stepRunning(text, "pnpm install")).toBe("      - run: pnpm install");
    expect(stepRunning(text, "nope")).toBe("");
  });

  test("secretNames lists unique secrets.X names sorted", () => {
    const text = "a: ${{ secrets.B }}\nb: ${{ secrets.A }}\nc: ${{ secrets.B }}";
    expect(secretNames(text)).toEqual(["A", "B"]);
    expect(secretNames("none")).toEqual([]);
  });
});
