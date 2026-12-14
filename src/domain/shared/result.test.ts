import { describe, expect, it } from "vitest";
import { err, ok } from "@/domain/shared/result";

describe("Result helpers", () => {
  it("ok wraps a value as a success", () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it("err wraps an error as a failure", () => {
    expect(err(["boom"])).toEqual({ ok: false, error: ["boom"] });
  });

  it("ok and err are discriminated by the ok flag", () => {
    expect(ok("a").ok).toBe(true);
    expect(err("a").ok).toBe(false);
  });
});
