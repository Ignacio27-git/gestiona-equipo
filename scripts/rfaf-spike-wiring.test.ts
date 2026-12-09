// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";

import { run, type SpikeIo } from "./rfaf-spike-core";
import { execute, readFixture } from "./rfaf-spike-wiring";
import { createFixtureFetch } from "@/infrastructure/rfaf";

function offlineIo(logs: string[]): SpikeIo {
  const unused = async () => {
    throw new Error("not used in offline mode");
  };
  return {
    fetch: unused,
    fixtureFetch: createFixtureFetch(readFixture),
    sleep: unused,
    now: () => 0,
    log: (line) => logs.push(line),
    loadEnvFile: () => {},
    fs: { mkdir: unused, writeFile: unused, readdir: unused, readFile: unused },
    anonymize: unused,
    captureSeeds: unused,
    execute,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("default (offline) mode runs the importer against the fixtures (TI-8, RP-9 S1)", () => {
  test("prints the extracted counts and the request count, and never touches the network", async () => {
    const globalFetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const logs: string[] = [];
    expect(await run([], {}, offlineIo(logs))).toBe(0);
    expect(globalFetch).not.toHaveBeenCalled();
    expect(logs).toContain('team C.D. MEDINA LAUXA "B"');
    expect(logs).toContain("players 11 (0 with a shirt number)");
    expect(logs).toContain("fixtures 24 (24 with a date, 0 with a time)");
    expect(logs).toContain("requests 2/15");
  });

  test("never prints person names, only counts", async () => {
    const logs: string[] = [];
    await run([], {}, offlineIo(logs));
    expect(logs.join("\n")).not.toMatch(/Player \d|Staff \d/);
  });

  test("an unreadable fixture set fails with a non-zero exit instead of reaching out", async () => {
    const globalFetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const logs: string[] = [];
    const io = { ...offlineIo(logs), fixtureFetch: createFixtureFetch(() => undefined) };
    expect(await run([], {}, io)).toBe(1);
    expect(globalFetch).not.toHaveBeenCalled();
    expect(logs.join("\n")).toMatch(/use manual entry/);
  });
});
