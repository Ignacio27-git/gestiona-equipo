// @vitest-environment node
import { describe, expect, test } from "vitest";

import { MIGRATIONS_DIR, listMigrations, readRepoFile } from "./helpers/repo";
import { findPublicTablesWithoutRls } from "./helpers/sql";

const NAME_PATTERN = /^(\d{14})_[a-z0-9_]+\.sql$/;

const files = listMigrations();

describe("supabase/migrations conventions", () => {
  test("S6.1 has at least one migration and every name is <14 digits>_<snake_case>.sql", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(file).toMatch(NAME_PATTERN);
    }
  });

  test("S6.2 timestamps are unique and the file list is already sorted by them", () => {
    const timestamps = files.map((file) => (NAME_PATTERN.exec(file) as RegExpExecArray)[1]);
    expect(timestamps.length).toBeGreaterThan(0);
    expect(new Set(timestamps).size).toBe(timestamps.length);
    expect(files).toEqual([...files].sort((a, b) => a.slice(0, 14).localeCompare(b.slice(0, 14))));
  });

  test("S6.3 each timestamp is a valid UTC date-time", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const stamp = (NAME_PATTERN.exec(file) as RegExpExecArray)[1] as string;
      const [year, month, day, hour, minute, second] = [
        stamp.slice(0, 4),
        stamp.slice(4, 6),
        stamp.slice(6, 8),
        stamp.slice(8, 10),
        stamp.slice(10, 12),
        stamp.slice(12, 14),
      ].map(Number) as [number, number, number, number, number, number];
      const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
      expect(date.toISOString().replace(/\D/g, "").slice(0, 14)).toBe(stamp);
    }
  });

  test("S7.1 every migration enables RLS on the public tables it creates", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(findPublicTablesWithoutRls(readRepoFile(`${MIGRATIONS_DIR}/${file}`)), file).toEqual([]);
    }
  });
});
