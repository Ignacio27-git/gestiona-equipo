import { act, renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { useReportFile } from "@/app/equipos/[teamId]/partidos/[matchId]/_lib/use-report-file";
import type { MinutesReport } from "@/application/match/minutes-report";

const report = (fileName: string): MinutesReport => ({
  fileName,
  title: "Informe de minutos",
  scoreLine: "Benjamín A 3 – 2 Betis",
  details: [],
  columns: ["Dorsal", "Jugador", "1ª P", "Total"],
  rows: [["7", "Lucas", "10:30", "10:30"]],
  legend: "POR = portero · INV = invitado",
});

const A = report("a.pdf");
const B = report("b.pdf");

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const pdf = (text: string) => new Blob([text], { type: "application/pdf" });

describe("useReportFile", () => {
  test("is generating until the renderer answers, then ready with a pdf File named after the report", async () => {
    const pending = deferred<Blob>();
    const render = vi.fn(() => pending.promise);

    const { result } = renderHook(() => useReportFile(A, render));
    expect(result.current).toEqual({ status: "generating" });
    expect(render).toHaveBeenCalledWith(A);

    await act(async () => pending.resolve(pdf("%PDF-a")));

    expect(result.current.status).toBe("ready");
    const file = (result.current as { status: "ready"; file: File }).file;
    expect(file.name).toBe("a.pdf");
    expect(file.type).toBe("application/pdf");
    expect(await file.text()).toBe("%PDF-a");
  });

  test("a failing renderer ends in failed, not in generating (S2.7e)", async () => {
    const render = vi.fn(async () => {
      throw new Error("boom");
    });

    const { result } = renderHook(() => useReportFile(A, render));
    await act(async () => void (await Promise.resolve()));

    expect(result.current).toEqual({ status: "failed" });
  });

  test("regenerates when the report changes and is generating meanwhile, never offering the old file", async () => {
    const first = deferred<Blob>();
    const second = deferred<Blob>();
    const render = vi.fn((input: MinutesReport) => (input.fileName === A.fileName ? first.promise : second.promise));

    const { result, rerender } = renderHook(({ input }) => useReportFile(input, render), { initialProps: { input: A } });
    await act(async () => first.resolve(pdf("%PDF-a")));
    expect(result.current.status).toBe("ready");

    rerender({ input: B });
    expect(result.current).toEqual({ status: "generating" });

    await act(async () => second.resolve(pdf("%PDF-b")));
    expect((result.current as { status: "ready"; file: File }).file.name).toBe("b.pdf");
    expect(render).toHaveBeenCalledTimes(2);
  });

  test("discards a stale result that arrives after the report changed", async () => {
    const first = deferred<Blob>();
    const second = deferred<Blob>();
    const render = vi.fn((input: MinutesReport) => (input.fileName === A.fileName ? first.promise : second.promise));

    const { result, rerender } = renderHook(({ input }) => useReportFile(input, render), { initialProps: { input: A } });
    rerender({ input: B });
    await act(async () => second.resolve(pdf("%PDF-b")));
    await act(async () => first.resolve(pdf("%PDF-a")));

    expect((result.current as { status: "ready"; file: File }).file.name).toBe("b.pdf");
  });

  test("an equal report in a new object does not render again (the log can be replaced with the same content)", async () => {
    const render = vi.fn(async () => pdf("%PDF-a"));

    const { result, rerender } = renderHook(({ input }) => useReportFile(input, render), { initialProps: { input: A } });
    await act(async () => void (await Promise.resolve()));
    rerender({ input: { ...A, rows: A.rows.map((row) => [...row]) } });

    expect(result.current.status).toBe("ready");
    expect(render).toHaveBeenCalledTimes(1);
  });

  test("does not update after unmount", async () => {
    const pending = deferred<Blob>();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = renderHook(() => useReportFile(A, () => pending.promise));
    unmount();
    await act(async () => pending.resolve(pdf("%PDF-a")));

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
