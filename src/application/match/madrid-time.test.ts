import { afterEach, describe, expect, it } from "vitest";

import { madridDate, madridToUtc, utcToMadrid } from "./madrid-time";

const utc = (iso: string): number => Date.parse(`${iso}Z`);

const toUtcCases: ReadonlyArray<readonly [string, string, string, string]> = [
  ["S4.1 winter (CET, UTC+1)", "2026-12-20", "16:00", "2026-12-20T15:00:00"],
  ["S4.1 summer (CEST, UTC+2)", "2026-07-12", "18:00", "2026-07-12T16:00:00"],
  ["S4.2 last minute before the gap", "2026-03-29", "01:59", "2026-03-29T00:59:00"],
  ["S4.2 first minute after the gap", "2026-03-29", "03:00", "2026-03-29T01:00:00"],
  ["S4.3 ambiguous hour resolves to the earlier occurrence (CEST)", "2026-10-25", "02:30", "2026-10-25T00:30:00"],
  ["S4.3 ambiguous hour start resolves to the earlier occurrence", "2026-10-25", "02:00", "2026-10-25T00:00:00"],
  ["S4.3 after the overlap (CET)", "2026-10-25", "03:00", "2026-10-25T02:00:00"],
  ["S4.3 before the overlap (CEST)", "2026-10-25", "01:59", "2026-10-24T23:59:00"],
  ["midnight in winter", "2026-12-20", "00:00", "2026-12-19T23:00:00"],
  ["late evening in winter stays on its Madrid day", "2026-12-20", "23:30", "2026-12-20T22:30:00"],
];

describe("madridToUtc", () => {
  it.each(toUtcCases)("%s", (_name, date, time, expectedIso) => {
    expect(madridToUtc(date, time)).toEqual({ ok: true, value: utc(expectedIso) });
  });

  it.each(["02:00", "02:30", "02:59"])("rejects the nonexistent local time %s on the DST start day (S4.2)", (time) => {
    expect(madridToUtc("2026-03-29", time)).toEqual({
      ok: false,
      error: { field: "time", code: "nonexistent-time" },
    });
  });

  it("accepts 02:30 on an ordinary day", () => {
    expect(madridToUtc("2026-03-28", "02:30")).toEqual({ ok: true, value: utc("2026-03-28T01:30:00") });
  });

  it.each([
    ["2026-02-30", "10:00", { field: "date", code: "invalid-date" }],
    ["", "10:00", { field: "date", code: "required" }],
    ["2026-12-20", "24:00", { field: "time", code: "invalid-time" }],
    ["2026-12-20", "9:00", { field: "time", code: "invalid-time" }],
  ])("rejects %j %j before converting", (date, time, error) => {
    expect(madridToUtc(date, time)).toEqual({ ok: false, error });
  });
});

describe("utcToMadrid", () => {
  it.each([
    ["2026-12-20T15:00:00", { date: "2026-12-20", time: "16:00" }],
    ["2026-07-12T16:00:00", { date: "2026-07-12", time: "18:00" }],
    ["2026-03-29T01:00:00", { date: "2026-03-29", time: "03:00" }],
    ["2026-10-25T00:30:00", { date: "2026-10-25", time: "02:30" }],
    ["2026-10-25T01:30:00", { date: "2026-10-25", time: "02:30" }],
    ["2026-12-20T23:30:00", { date: "2026-12-21", time: "00:30" }],
  ])("shows %s as Madrid local time", (iso, expected) => {
    expect(utcToMadrid(utc(iso))).toEqual(expected);
  });
});

describe("madridDate", () => {
  it.each([
    ["2026-12-20T23:30:00", "2026-12-21"],
    ["2026-12-20T22:30:00", "2026-12-20"],
    ["2026-12-20T22:59:59", "2026-12-20"],
    ["2026-07-12T21:59:59", "2026-07-12"],
    ["2026-07-12T22:00:00", "2026-07-13"],
    ["2026-10-25T21:59:59", "2026-10-25"],
    ["2026-10-25T23:00:00", "2026-10-26"],
    ["2026-03-28T23:00:00", "2026-03-29"],
  ])("%s is Madrid day %s", (iso, expected) => {
    expect(madridDate(utc(iso))).toBe(expected);
  });
});

describe("round trip (S4.4)", () => {
  const days = ["2026-03-28", "2026-03-29", "2026-03-30", "2026-07-12", "2026-10-24", "2026-10-25", "2026-10-26", "2026-12-20"];
  const times = ["00:00", "00:30", "01:30", "03:00", "12:00", "17:45", "23:30", "23:59"];

  it("returns the same local date and time for every existing local time", () => {
    let converted = 0;
    for (const date of days) {
      for (const time of times) {
        const result = madridToUtc(date, time);
        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(utcToMadrid(result.value)).toEqual({ date, time });
          converted += 1;
        }
      }
    }
    expect(converted).toBe(days.length * times.length);
  });
});

describe("independent of the server time zone (S4.5)", () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it.each(["UTC", "Pacific/Auckland", "America/Los_Angeles", "Europe/Madrid"])("gives the same results under TZ=%s", (zone) => {
    process.env.TZ = zone;
    for (const [, date, time, expectedIso] of toUtcCases) {
      expect(madridToUtc(date, time)).toEqual({ ok: true, value: utc(expectedIso) });
    }
    expect(madridToUtc("2026-03-29", "02:30").ok).toBe(false);
    expect(madridDate(utc("2026-12-20T23:30:00"))).toBe("2026-12-21");
    expect(utcToMadrid(utc("2026-12-20T15:00:00"))).toEqual({ date: "2026-12-20", time: "16:00" });
  });
});
