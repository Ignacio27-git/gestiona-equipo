import { describe, expect, test } from "vitest";

import {
  PAGES_LIMIT,
  PINNED_LIMIT,
  lruTrim,
  parsePagesIndex,
  pinOnly,
  planEviction,
  removeEntries,
  touchEntry,
  type PagesIndex,
} from "@/application/pwa/lru-index";

describe("limits", () => {
  test("six visited pages plus two pinned", () => {
    expect(PAGES_LIMIT).toBe(6);
    expect(PINNED_LIMIT).toBe(2);
  });
});

describe("lruTrim", () => {
  test("returns the oldest keys beyond the limit", () => {
    expect(lruTrim(["a", "b", "c"], 2)).toEqual(["a"]);
    expect(lruTrim(["a", "b", "c"], 3)).toEqual([]);
    expect(lruTrim(["a", "b", "c"], 0)).toEqual(["a", "b", "c"]);
    expect(lruTrim(["a", "b", "c"], 10)).toEqual([]);
  });
});

describe("touchEntry", () => {
  test("adds an entry as the most recent one without mutating the input", () => {
    const index: PagesIndex = { a: { usedAt: 1, pinned: false } };
    const next = touchEntry(index, "b", 5);
    expect(next).toEqual({ a: { usedAt: 1, pinned: false }, b: { usedAt: 5, pinned: false } });
    expect(index).toEqual({ a: { usedAt: 1, pinned: false } });
  });

  test("a revisit refreshes the time and keeps the pin", () => {
    const next = touchEntry({ a: { usedAt: 1, pinned: true } }, "a", 9);
    expect(next).toEqual({ a: { usedAt: 9, pinned: true } });
  });
});

describe("pinOnly", () => {
  test("pins the given keys and unpins the rest", () => {
    const index: PagesIndex = {
      a: { usedAt: 1, pinned: true },
      b: { usedAt: 2, pinned: false },
      c: { usedAt: 3, pinned: false },
    };
    expect(pinOnly(index, ["b", "c", "missing"])).toEqual({
      a: { usedAt: 1, pinned: false },
      b: { usedAt: 2, pinned: true },
      c: { usedAt: 3, pinned: true },
    });
  });
});

describe("planEviction", () => {
  const visited = (count: number, from = 1): PagesIndex =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`p${from + i}`, { usedAt: from + i, pinned: false }]));

  test("keeps everything within the caps", () => {
    expect(planEviction(visited(6))).toEqual([]);
  });

  test("evicts the least recently used visited page beyond six", () => {
    expect(planEviction(visited(7))).toEqual(["p1"]);
  });

  test("a refreshed page is evicted last", () => {
    const refreshed = touchEntry(visited(6), "p1", 100);
    expect(planEviction(touchEntry(refreshed, "p7", 101))).toEqual(["p2"]);
  });

  test("pinned entries do not count against the six", () => {
    const index: PagesIndex = {
      ...visited(6),
      d: { usedAt: 0, pinned: true },
      e: { usedAt: 0, pinned: true },
    };
    expect(planEviction(index)).toEqual([]);
  });

  test("a third pinned entry evicts the oldest pinned one", () => {
    const index: PagesIndex = {
      x: { usedAt: 1, pinned: true },
      y: { usedAt: 2, pinned: true },
      z: { usedAt: 3, pinned: true },
    };
    expect(planEviction(index)).toEqual(["x"]);
  });
});

describe("removeEntries", () => {
  test("drops the given keys", () => {
    const index: PagesIndex = { a: { usedAt: 1, pinned: false }, b: { usedAt: 2, pinned: false } };
    expect(removeEntries(index, ["a"])).toEqual({ b: { usedAt: 2, pinned: false } });
  });
});

describe("parsePagesIndex", () => {
  test("accepts a well-formed index", () => {
    expect(parsePagesIndex({ a: { usedAt: 1, pinned: true } })).toEqual({ a: { usedAt: 1, pinned: true } });
  });

  test.each([null, undefined, 3, "x", [], { a: 1 }, { a: { usedAt: "1", pinned: false } }, { a: { usedAt: 1 } }])(
    "falls back to an empty index for %j",
    (garbage) => {
      expect(parsePagesIndex(garbage)).toEqual({});
    },
  );
});
