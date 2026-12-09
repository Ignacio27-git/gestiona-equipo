// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import type { FetchLike } from "./client";
import { captureSeedPages, SEED_PAGES } from "./seed-pages";

const CONTACT = "club@example.test";

function setup(responses: Array<Response | Error> = []) {
  let clock = 0;
  const queue = [...responses];
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const sleeps: number[] = [];
  const fetchFake = vi.fn<FetchLike>(async (url, init) => {
    calls.push({ url, init });
    const next = queue.shift() ?? new Response(Uint8Array.from([0x3c, 0xd1, 0x3e]), { status: 200 });
    if (next instanceof Error) throw next;
    return next;
  });
  const deps = {
    fetch: fetchFake,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      clock += ms;
    },
    now: () => clock,
    contact: CONTACT,
  };
  return { deps, fetchFake, calls, sleeps };
}

describe("SEED_PAGES", () => {
  test("lists the calendar then the team page on the only allowed host, https", () => {
    expect(SEED_PAGES.map((page) => page.name)).toEqual(["calendar", "team"]);
    for (const page of SEED_PAGES) {
      const url = new URL(page.url);
      expect(url.protocol).toBe("https:");
      expect(url.hostname).toBe("www.rfaf.es");
    }
    expect(SEED_PAGES.length).toBeLessThanOrEqual(15);
  });

  test("seed URLs carry only public competition and team codes (numeric query values)", () => {
    for (const page of SEED_PAGES) {
      for (const [, value] of new URL(page.url).searchParams) expect(value).toMatch(/^\d+$/);
    }
  });
});

describe("captureSeedPages", () => {
  test("fetches each seed sequentially, 3 s apart, and hands over the bytes as received", async () => {
    const { deps, calls, sleeps } = setup();
    const pages: Array<{ name: string; path: string; bytes: Uint8Array }> = [];
    const result = await captureSeedPages(deps, (name, page) => pages.push({ name, path: page.path, bytes: page.bytes }));
    expect(calls.map((call) => call.url)).toEqual(SEED_PAGES.map((page) => page.url));
    expect(sleeps).toEqual([3000]);
    expect(result.requestCount).toBe(2);
    expect(pages.map((page) => page.name)).toEqual(["calendar", "team"]);
    expect(pages[0]?.bytes).toEqual(Uint8Array.from([0x3c, 0xd1, 0x3e]));
    expect(pages[0]?.path).toMatch(/^\/pnfg\/NPcd\/NFG_VisCalendario_Vis\?/);
    const userAgent = (calls[0]?.init.headers as Record<string, string>)["User-Agent"];
    expect(userAgent).toContain(CONTACT);
  });

  test("does not touch the network without a contact", async () => {
    const { deps, fetchFake } = setup();
    await expect(captureSeedPages({ ...deps, contact: "" }, () => {})).rejects.toBeInstanceOf(ImporterError);
    expect(fetchFake).not.toHaveBeenCalled();
  });

  test("a 403 on the first page aborts: the second seed is never requested, no retry", async () => {
    const { deps, fetchFake } = setup([new Response("no", { status: 403 })]);
    const onPage = vi.fn();
    await expect(captureSeedPages(deps, onPage)).rejects.toMatchObject({ reason: "blocked" });
    expect(fetchFake).toHaveBeenCalledTimes(1);
    expect(onPage).not.toHaveBeenCalled();
  });

  test("a page after a captcha is not requested", async () => {
    const { deps, fetchFake } = setup([new Response("<div class='g-recaptcha'></div>", { status: 200 })]);
    await expect(captureSeedPages(deps, () => {})).rejects.toMatchObject({ reason: "blocked" });
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });
});
