// @vitest-environment node
import { isAbsolute } from "node:path";
import { describe, expect, test } from "vitest";

import { listRepoFiles, readRepoFile, repoFileExists, REPO_ROOT } from "./helpers/repo";

describe("repo helpers", () => {
  test("resolve the repo root from the helper location, not from cwd", () => {
    expect(isAbsolute(REPO_ROOT)).toBe(true);
    expect(repoFileExists("package.json")).toBe(true);
    expect(JSON.parse(readRepoFile("package.json")).name).toBe("gestiona-equipo");
  });

  test("report missing files and folders without throwing", () => {
    expect(repoFileExists("definitely/not/here.txt")).toBe(false);
    expect(listRepoFiles("definitely/not/here")).toEqual([]);
  });

  test("list nested files as repo-relative POSIX paths", () => {
    const files = listRepoFiles("tests/infra");
    expect(files).toContain("tests/infra/helpers/repo.ts");
    expect(files).toContain("tests/infra/repo.test.ts");
  });
});
