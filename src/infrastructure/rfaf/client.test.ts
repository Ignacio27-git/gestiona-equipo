// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, test, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { createRfafClient, type FetchLike } from "./client";
import { HEADER_VALUE_NAMES, type RfafTraceEvent } from "./trace";

const BASE = "https://www.rfaf.es";
const CONTACT = "club@example.test";

function latin9Response(body: number[] | string, init: ResponseInit = {}): Response {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : Uint8Array.from(body);
  return new Response(bytes, { status: 200, ...init });
}

function setup(responses: Array<Response | Error | (() => Promise<Response>)> = []) {
  let clock = 0;
  const queue = [...responses];
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const sleeps: number[] = [];
  const fetchFake = vi.fn<FetchLike>(async (url, init) => {
    calls.push({ url, init });
    const next = queue.shift() ?? latin9Response("<html>ok</html>");
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next() : next;
  });
  const sleep = vi.fn(async (ms: number) => {
    sleeps.push(ms);
    clock += ms;
  });
  const deps = { fetch: fetchFake, sleep, now: () => clock, contact: CONTACT };
  return {
    deps,
    fetchFake,
    sleep,
    sleeps,
    calls,
    advance: (ms: number) => {
      clock += ms;
    },
    client: createRfafClient(deps),
  };
}

async function reasonOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ImporterError);
    expect((error as ImporterError).message).toMatch(/use manual entry$/);
    return (error as ImporterError).reason;
  }
  return undefined;
}

afterEach(() => vi.restoreAllMocks());

describe("RP-1 honest User-Agent and contact", () => {
  test("S1 every request carries a User-Agent with the contact and no browser token", async () => {
    const { client, calls } = setup();
    await client.get(`${BASE}/a`);
    await client.get(`${BASE}/b`);
    expect(calls).toHaveLength(2);
    for (const { init } of calls) {
      const userAgent = (init.headers as Record<string, string>)["User-Agent"];
      expect(userAgent).toContain(CONTACT);
      expect(userAgent).not.toMatch(/Mozilla/i);
    }
  });

  test.each([undefined, "", "   "])("S2 contact %j refuses before calling fetch", async (contact) => {
    const { deps, fetchFake } = setup();
    const client = createRfafClient({ ...deps, contact });
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("misconfigured");
    expect(fetchFake).not.toHaveBeenCalled();
    expect(client.requestCount()).toBe(0);
  });
});

describe("RP-2 sequential requests", () => {
  test("S1 the second request starts only after the first one resolved", async () => {
    let release: (response: Response) => void = () => {};
    const first = () => new Promise<Response>((resolve) => (release = resolve));
    const { client, fetchFake } = setup([first]);
    const one = client.get(`${BASE}/one`);
    const two = client.get(`${BASE}/two`);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchFake).toHaveBeenCalledTimes(1);
    release(latin9Response("first"));
    expect((await one).body).toBe("first");
    await two;
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });
});

describe("RP-3 minimum interval", () => {
  test("S3 the first request does not wait", async () => {
    const { client, sleep } = setup();
    await client.get(`${BASE}/a`);
    expect(sleep).not.toHaveBeenCalled();
  });

  test("S1 waits exactly the remaining time since the previous request started", async () => {
    const { client, sleeps, advance } = setup();
    await client.get(`${BASE}/a`);
    advance(500);
    await client.get(`${BASE}/b`);
    expect(sleeps).toEqual([2500]);
  });

  test("S2 does not wait when 3000 ms already passed", async () => {
    const { client, sleep, advance } = setup();
    await client.get(`${BASE}/a`);
    advance(3000);
    await client.get(`${BASE}/b`);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe("RP-4 request cap and RP-12 count", () => {
  test("S1 the 16th request throws limit-exceeded without calling fetch", async () => {
    const { client, fetchFake } = setup();
    for (let index = 0; index < 15; index += 1) await client.get(`${BASE}/p${index}`);
    expect(client.requestCount()).toBe(15);
    expect(await reasonOf(client.get(`${BASE}/p15`))).toBe("limit-exceeded");
    expect(fetchFake).toHaveBeenCalledTimes(15);
    expect(client.requestCount()).toBe(15);
  });

  test("S2 requestCount counts the request that triggered an abort", async () => {
    const { client } = setup([latin9Response("", { status: 500 })]);
    await reasonOf(client.get(`${BASE}/a`));
    expect(client.requestCount()).toBe(1);
  });
});

describe("RP-5 single host", () => {
  test.each([
    ["other host", "https://evil.test/x"],
    ["plain http", "http://www.rfaf.es/x"],
    ["lookalike suffix", "https://www.rfaf.es.evil.test/x"],
    ["lookalike prefix", "https://evilrfaf.es/x"],
    ["apex host", "https://rfaf.es/x"],
    ["userinfo trick", "https://www.rfaf.es@evil.test/x"],
    ["protocol-relative", "//evil.test/x"],
  ])("S1/S2/S4 rejects %s without a request", async (_name, url) => {
    const { client, fetchFake } = setup();
    expect(await reasonOf(client.get(url))).toBe("misconfigured");
    expect(fetchFake).not.toHaveBeenCalled();
  });

  test("a path is resolved against the allowed host", async () => {
    const { client, calls } = setup();
    await client.get("/a?x=1");
    expect(calls[0]?.url).toBe(`${BASE}/a?x=1`);
  });

  test("S3 a redirect to another host is not followed", async () => {
    const { client, fetchFake } = setup([
      latin9Response("", { status: 302, headers: { Location: "https://evil.test/y" } }),
    ]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("misconfigured");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("same-host redirects are followed manually, counted and keep cookies", async () => {
    const hop = latin9Response("", { status: 302, headers: { Location: "/next" } });
    hop.headers.append("Set-Cookie", "SID=abc; Path=/");
    const { client, calls } = setup([hop, latin9Response("landed")]);
    const page = await client.get(`${BASE}/a`);
    expect(page).toEqual({ url: `${BASE}/next`, body: "landed" });
    expect(calls.map((call) => call.init.redirect)).toEqual(["manual", "manual"]);
    expect((calls[1]?.init.headers as Record<string, string>).Cookie).toBe("SID=abc");
    expect(client.requestCount()).toBe(2);
  });

  test("a redirect without Location is unavailable", async () => {
    const { client } = setup([latin9Response("", { status: 302 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
  });

  test("an endless redirect loop ends at the cap", async () => {
    const loop = Array.from({ length: 20 }, () =>
      latin9Response("", { status: 302, headers: { Location: "/again" } }),
    );
    const { client, fetchFake } = setup(loop);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("limit-exceeded");
    expect(fetchFake).toHaveBeenCalledTimes(15);
  });
});

describe("RP-6 abort without retry", () => {
  test.each([
    ["403", latin9Response("no", { status: 403 })],
    ["429 with Retry-After", latin9Response("slow", { status: 429, headers: { "Retry-After": "1" } })],
    ["captcha in a 200 body", latin9Response('<div class="g-recaptcha"></div>')],
  ])("S1-S3 %s is blocked and never retried", async (_name, response) => {
    const { client, fetchFake, sleep } = setup([response]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(fetchFake).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test("S4 a 5xx aborts as unavailable without retry", async () => {
    const { client, fetchFake } = setup([latin9Response("", { status: 503 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("S4 a network error aborts as unavailable without retry", async () => {
    const { client, fetchFake } = setup([new TypeError("fetch failed")]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["blocked", latin9Response("no", { status: 403 })],
    ["unavailable", latin9Response("", { status: 500 })],
  ])("after a %s abort the client sends nothing more", async (reason, response) => {
    const { client, fetchFake } = setup([response]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe(reason);
    expect(await reasonOf(client.get(`${BASE}/b`))).toBe(reason);
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["Google reCAPTCHA widget", '<div class="g-recaptcha" data-sitekey="k"></div>'],
    ["hCaptcha widget", '<div class="h-captcha"></div>'],
    ["Cloudflare Turnstile", '<div class="cf-turnstile"></div>'],
    ["challenge script", '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>'],
    ["reCAPTCHA api script", '<script src="https://www.google.com/recaptcha/api.js"></script>'],
    ["challenge title", "<html><head><title>Captcha de seguridad</title></head></html>"],
  ])("S3 a %s is blocked (refined against the real pages)", async (_name, body) => {
    const { client } = setup([latin9Response(body)]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
  });

  test("a page that merely mentions the word captcha in its text is not blocked", async () => {
    const body = "<html><head><title>Noticias</title></head><body><p>Resuelva el captcha de la sede.</p></body></html>";
    const { client } = setup([latin9Response(body)]);
    expect((await client.get(`${BASE}/a`)).body).toBe(body);
  });

  test("the real RFAF pages (anonymized fixtures) are not flagged as a captcha", async () => {
    for (const file of ["calendar.html", "team.html"]) {
      const bytes = new Uint8Array(readFileSync(join(__dirname, "__fixtures__", file)));
      const { client } = setup([new Response(bytes, { status: 200 })]);
      expect((await client.get(`${BASE}/a`)).body.length).toBeGreaterThan(30_000);
    }
  });

  test("a normal page without a captcha marker is not blocked", async () => {
    const { client } = setup([latin9Response("<html>Plantilla</html>")]);
    expect((await client.get(`${BASE}/a`)).body).toBe("<html>Plantilla</html>");
  });
});

describe("RP-7 session cookies", () => {
  function withCookie(response: Response, cookie: string): Response {
    response.headers.append("Set-Cookie", cookie);
    return response;
  }

  test("S1/S2 sends the captured cookie and the newest value", async () => {
    const { client, calls } = setup([
      withCookie(latin9Response("1"), "SID=abc; Path=/"),
      withCookie(latin9Response("2"), "SID=def; Path=/"),
      latin9Response("3"),
    ]);
    await client.get(`${BASE}/a`);
    await client.get(`${BASE}/b`);
    await client.get(`${BASE}/c`);
    const cookies = calls.map((call) => (call.init.headers as Record<string, string>).Cookie);
    expect(cookies).toEqual([undefined, "SID=abc", "SID=def"]);
  });

  test("S3 the cookie value never reaches logs, errors or the onResponse hook", async () => {
    const secret = "S3cr3t-value-123";
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const seen: unknown[] = [];
    const { deps } = setup([
      withCookie(latin9Response("1"), `SID=${secret}; Path=/`),
      latin9Response("", { status: 500 }),
    ]);
    const client = createRfafClient({ ...deps, onResponse: (page) => seen.push(page) });
    await client.get(`${BASE}/a`);
    let message = "";
    try {
      await client.get(`${BASE}/b`);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe("");
    expect(message).not.toContain(secret);
    expect(JSON.stringify(seen)).not.toContain(secret);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  test("S4 a new client starts with an empty jar", async () => {
    const first = setup([withCookie(latin9Response("1"), "SID=abc")]);
    await first.client.get(`${BASE}/a`);
    const second = setup();
    await second.client.get(`${BASE}/a`);
    expect((second.calls[0]?.init.headers as Record<string, string>).Cookie).toBeUndefined();
  });
});

describe("RP-8 decoding and the onResponse hook", () => {
  test("decodes the body as ISO-8859-15", async () => {
    const { client } = setup([latin9Response([0xe1, 0xf1, 0xa4, 0xf3])]);
    expect((await client.get(`${BASE}/a`)).body).toBe("áñ€ó");
  });

  test("onResponse receives the raw bytes, path, status and content type only", async () => {
    const seen: unknown[] = [];
    const { deps } = setup([
      latin9Response([0xd1, 0x41], { headers: { "Content-Type": "text/html; charset=iso-8859-15" } }),
    ]);
    const client = createRfafClient({ ...deps, onResponse: (page) => seen.push(page) });
    await client.get(`${BASE}/team?id=1`);
    expect(seen).toEqual([
      {
        path: "/team?id=1",
        status: 200,
        contentType: "text/html; charset=iso-8859-15",
        bytes: Uint8Array.from([0xd1, 0x41]),
      },
    ]);
  });
});

describe("RID-1 trace events from every response", () => {
  function traceSetup(responses: Array<Response | Error | (() => Promise<Response>)> = []) {
    const base = setup(responses);
    const events: RfafTraceEvent[] = [];
    const client = createRfafClient({ ...base.deps, onTrace: (event) => events.push(event) });
    return { ...base, client, events };
  }

  const redirect = (location: string, headers: Record<string, string> = {}) =>
    new Response(null, { status: 302, headers: { Location: location, ...headers } });

  test("S1 a 200 page reports status, media type, byte size and the cookie flag, and no redirect", async () => {
    const { client, events } = traceSetup([
      latin9Response("<html>ok</html>", { headers: { "Content-Type": "text/html; charset=iso-8859-15" } }),
    ]);
    await client.get(`${BASE}/team?id=1`);
    expect(events).toEqual([
      {
        kind: "hop",
        hop: 0,
        path: "/team?id",
        status: 200,
        contentType: "text/html",
        bytes: "<html>ok</html>".length,
        setCookie: false,
        location: null,
        headers: ["content-type"],
        cookies: [],
      },
    ]);
  });

  test("S2/S8 a same-host redirect is reported before it is followed, and hops stay consecutive across pages", async () => {
    const { client, events, calls } = traceSetup([
      redirect("/login?returnUrl=%2Fprivate%3Ftoken%3DX"),
      latin9Response("<html>a</html>"),
      latin9Response("<html>b</html>"),
    ]);
    await client.get(`${BASE}/a`);
    await client.get(`${BASE}/b?x=1`);
    expect(calls).toHaveLength(3);
    expect(events.map((e) => (e.kind === "hop" ? [e.hop, e.status, e.path, e.location] : e.kind))).toEqual([
      [0, 302, "/a", "/login?returnUrl"],
      [1, 200, "/login?returnUrl", null],
      [2, 200, "/b?x", null],
    ]);
    expect(events[0]).toMatchObject({ bytes: null });
    expect(JSON.stringify(events)).not.toMatch(/token|private|=X/);
  });

  test("S3 a 403 is reported and the client still reports blocked", async () => {
    const { client, events } = traceSetup([new Response("no", { status: 403 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(events).toMatchObject([{ kind: "hop", hop: 0, status: 403, bytes: null, location: null }]);
  });

  test("S4 a 429 is reported and the client still reports blocked", async () => {
    const { client, events } = traceSetup([new Response("slow", { status: 429 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(events).toMatchObject([{ kind: "hop", status: 429 }]);
  });

  test.each([500, 503])("S5 a %i is reported and the client still reports unavailable", async (status) => {
    const { client, events } = traceSetup([new Response("down", { status })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(events).toMatchObject([{ kind: "hop", status }]);
  });

  test("an off-host redirect is reported with its hostname only, then rejected as before", async () => {
    const { client, events, calls } = traceSetup([redirect("https://waf.example.net/challenge/deep?token=SECRET")]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("misconfigured");
    expect(calls).toHaveLength(1);
    expect(events).toEqual([
      {
        kind: "hop",
        hop: 0,
        path: "/a",
        status: 302,
        contentType: null,
        bytes: null,
        setCookie: false,
        location: null,
        locationHost: "waf.example.net",
        headers: ["location"],
        cookies: [],
      },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/challenge|SECRET|token/);
  });

  test("a redirect without a target is reported with a null location", async () => {
    const { client, events } = traceSetup([new Response(null, { status: 302 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(events).toMatchObject([{ kind: "hop", status: 302, location: null }]);
  });

  test("S7 the cookie flag is a boolean, the cookie name is listed and its value reaches no event", async () => {
    const { client, events } = traceSetup([
      redirect("/b", { "Set-Cookie": "sid=SECRET; Path=/" }),
      latin9Response("<html>ok</html>"),
    ]);
    await client.get(`${BASE}/a`);
    expect(events.map((e) => (e.kind === "hop" ? e.setCookie : null))).toEqual([true, false]);
    expect(events.map((e) => (e.kind === "hop" ? e.cookies : null))).toEqual([["sid"], []]);
    expect(JSON.stringify(events)).not.toContain("SECRET");
  });

  test("S6 a rejected fetch reports a transport event with the error name and code, never its message", async () => {
    const reset = new TypeError("fetch failed: secret message", { cause: { code: "ECONNRESET" } });
    const { client, events } = traceSetup([reset]);
    expect(await reasonOf(client.get(`${BASE}/a?id=SECRET`))).toBe("unavailable");
    expect(events).toEqual([{ kind: "transport", hop: 0, path: "/a?id", error: "TypeError", code: "ECONNRESET" }]);
    expect(JSON.stringify(events)).not.toMatch(/secret/i);
  });

  test("S6 an abort is reported by its name, with a null code", async () => {
    const { client, events } = traceSetup([new DOMException("timed out after 10000 ms", "AbortError")]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(events).toEqual([{ kind: "transport", hop: 0, path: "/a", error: "AbortError", code: null }]);
  });

  test("no event carries the User-Agent or the contact", async () => {
    const { client, events } = traceSetup([redirect("/b"), new Response("down", { status: 503 })]);
    await reasonOf(client.get(`${BASE}/a`));
    expect(JSON.stringify(events)).not.toContain(CONTACT);
    expect(JSON.stringify(events)).not.toMatch(/automated-client|gestiona-equipo/);
  });

  test("RID-9 a throwing onTrace changes neither the page nor the error", async () => {
    const { deps } = setup([redirect("/b"), latin9Response("<html>ok</html>"), new Response("no", { status: 403 })]);
    const client = createRfafClient({
      ...deps,
      onTrace: () => {
        throw new Error("sink exploded");
      },
    });
    expect((await client.get(`${BASE}/a`)).body).toBe("<html>ok</html>");
    expect(await reasonOf(client.get(`${BASE}/c`))).toBe("blocked");
    expect(client.requestCount()).toBe(3);
  });

  test("without onTrace the behavior is the one it always had, and onResponse still sees 2xx pages only", async () => {
    const seen: number[] = [];
    const { deps } = setup([redirect("/b"), latin9Response("<html>ok</html>")]);
    const client = createRfafClient({ ...deps, onResponse: (page) => seen.push(page.status) });
    expect((await client.get(`${BASE}/a`)).url).toBe(`${BASE}/b`);
    expect(seen).toEqual([200]);
  });
});

describe("RP-6 one session repeat of an empty 200 (D-54)", () => {
  /** A 200 with 0 bytes that issues a session cookie: the shape production answered with (step 3.4). */
  const emptyWithCookie = (cookie = "SID=abc; Path=/") =>
    new Response(new Uint8Array(0), { status: 200, headers: { "Set-Cookie": cookie } });
  const page = (body = "<html>page</html>") => latin9Response(body);
  const redirect = (location: string) => new Response(null, { status: 302, headers: { Location: location } });
  const cookieOf = (call: { init: RequestInit } | undefined) =>
    (call?.init.headers as Record<string, string> | undefined)?.Cookie;

  function traceSetup(responses: Array<Response | Error | (() => Promise<Response>)> = []) {
    const base = setup(responses);
    const events: RfafTraceEvent[] = [];
    const client = createRfafClient({ ...base.deps, onTrace: (event) => events.push(event) });
    return { ...base, client, events };
  }

  test("S5 an empty 200 with a cookie is requested again once, with the cookie, after the usual spacing", async () => {
    const { client, calls, sleeps } = setup([emptyWithCookie(), page()]);
    const result = await client.get(`${BASE}/team?id=1`);
    expect(result).toEqual({ url: `${BASE}/team?id=1`, body: "<html>page</html>" });
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/team?id=1`, `${BASE}/team?id=1`]);
    expect(cookieOf(calls[0])).toBeUndefined();
    expect(cookieOf(calls[1])).toBe("SID=abc");
    expect(sleeps).toEqual([3000]);
    expect(client.requestCount()).toBe(2);
  });

  test("S6 an empty 200 without a cookie is not repeated", async () => {
    const { client, fetchFake } = setup([new Response(new Uint8Array(0), { status: 200 })]);
    expect((await client.get(`${BASE}/a`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("S7 a non-empty 200 with a cookie is not repeated", async () => {
    const withCookie = latin9Response("<html>x</html>");
    withCookie.headers.append("Set-Cookie", "SID=abc");
    const { client, fetchFake } = setup([withCookie]);
    expect((await client.get(`${BASE}/a`)).body).toBe("<html>x</html>");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("an empty 204 with a cookie is not repeated: only a 200 is", async () => {
    const { client, fetchFake } = setup([new Response(null, { status: 204, headers: { "Set-Cookie": "SID=abc" } })]);
    expect((await client.get(`${BASE}/a`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("a body of only whitespace is not empty and is not repeated", async () => {
    const { client, fetchFake } = setup([latin9Response(" ", { headers: { "Set-Cookie": "SID=abc" } })]);
    expect((await client.get(`${BASE}/a`)).body).toBe(" ");
    expect(fetchFake).toHaveBeenCalledTimes(1);
  });

  test("an empty 200 whose cookie came on an earlier response only is not repeated", async () => {
    const first = latin9Response("<html>first</html>");
    first.headers.append("Set-Cookie", "SID=abc");
    const { client, fetchFake } = setup([first, new Response(new Uint8Array(0), { status: 200 })]);
    await client.get(`${BASE}/a`);
    expect((await client.get(`${BASE}/b`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test("S8 a repeat that is still empty makes no third request and returns an empty body", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), emptyWithCookie("SID=def; Path=/")]);
    expect((await client.get(`${BASE}/a`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(2);
    expect(client.requestCount()).toBe(2);
  });

  test("S8 a repeat that is empty without a cookie makes no third request either", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), new Response(new Uint8Array(0), { status: 200 })]);
    expect((await client.get(`${BASE}/a`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test("S15 the budget is per get(): each call repeats once", async () => {
    const { client, calls } = setup([emptyWithCookie(), page("one"), emptyWithCookie(), page("two")]);
    expect((await client.get(`${BASE}/a`)).body).toBe("one");
    expect((await client.get(`${BASE}/b`)).body).toBe("two");
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/a`, `${BASE}/a`, `${BASE}/b`, `${BASE}/b`]);
  });

  test("S9 after a redirect the final URL is repeated, not the original", async () => {
    const { client, calls } = setup([redirect("/b"), emptyWithCookie(), page()]);
    const result = await client.get(`${BASE}/a`);
    expect(result).toEqual({ url: `${BASE}/b`, body: "<html>page</html>" });
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/a`, `${BASE}/b`, `${BASE}/b`]);
  });

  test("S12 a redirect after the repeat is followed and the page is returned", async () => {
    const { client, calls } = setup([emptyWithCookie(), redirect("/c"), page()]);
    const result = await client.get(`${BASE}/a`);
    expect(result).toEqual({ url: `${BASE}/c`, body: "<html>page</html>" });
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/a`, `${BASE}/a`, `${BASE}/c`]);
  });

  test("S12 a second empty session response in the same get() is not repeated again", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), redirect("/c"), emptyWithCookie("SID=def")]);
    expect((await client.get(`${BASE}/a`)).body).toBe("");
    expect(fetchFake).toHaveBeenCalledTimes(3);
  });

  test("S10 a 403 on the repeat is blocked and nothing more is sent", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), new Response("no", { status: 403 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(await reasonOf(client.get(`${BASE}/b`))).toBe("blocked");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test("a captcha on the repeat is blocked", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), page('<div class="g-recaptcha"></div>')]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test("S11 a 429 on the repeat is blocked and not retried", async () => {
    const { client, fetchFake } = setup([emptyWithCookie(), new Response("slow", { status: 429 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["a 503", new Response("down", { status: 503 })],
    ["a rejected fetch", new TypeError("fetch failed")],
  ])("S11 %s on the repeat is unavailable with exactly two requests", async (_name, failure) => {
    const { client, fetchFake } = setup([emptyWithCookie(), failure]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(fetchFake).toHaveBeenCalledTimes(2);
  });

  test("S13 onResponse sees the repeat page only, never the empty first response", async () => {
    const seen: Array<{ path: string; status: number; length: number }> = [];
    const { deps } = setup([emptyWithCookie(), page("<html>page</html>")]);
    const client = createRfafClient({
      ...deps,
      onResponse: (response) => seen.push({ path: response.path, status: response.status, length: response.bytes.length }),
    });
    await client.get(`${BASE}/a`);
    expect(seen).toEqual([{ path: "/a", status: 200, length: "<html>page</html>".length }]);
  });

  test("S14 the cookie value reaches no error, result or console output", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const ok = setup([emptyWithCookie("SID=SECRET-123; Path=/"), page()]);
    const result = await ok.client.get(`${BASE}/a`);
    expect(JSON.stringify(result)).not.toContain("SECRET-123");
    const failing = setup([emptyWithCookie("SID=SECRET-123; Path=/"), new Response("down", { status: 500 })]);
    let message = "";
    try {
      await failing.client.get(`${BASE}/a`);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe("");
    expect(message).not.toContain("SECRET-123");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  test("RP-4 S3 an empty session response as the 15th request ends as limit-exceeded without a 16th fetch", async () => {
    const prior = Array.from({ length: 14 }, () => page("x"));
    const { client, fetchFake } = setup([...prior, emptyWithCookie()]);
    for (let index = 0; index < 14; index += 1) await client.get(`${BASE}/p${index}`);
    expect(await reasonOf(client.get(`${BASE}/last`))).toBe("limit-exceeded");
    expect(fetchFake).toHaveBeenCalledTimes(15);
    expect(client.requestCount()).toBe(15);
  });

  test("RP-4 S4 an empty session response as the 14th request still gets its repeat as the 15th", async () => {
    const prior = Array.from({ length: 13 }, () => page("x"));
    const { client, fetchFake } = setup([...prior, emptyWithCookie(), page("done")]);
    for (let index = 0; index < 13; index += 1) await client.get(`${BASE}/p${index}`);
    expect((await client.get(`${BASE}/last`)).body).toBe("done");
    expect(fetchFake).toHaveBeenCalledTimes(15);
    expect(client.requestCount()).toBe(15);
  });

  test("RP-12 S2 requestCount includes a redirect hop, the empty response and the repeat", async () => {
    const { client } = setup([redirect("/b"), emptyWithCookie(), page()]);
    await client.get(`${BASE}/a`);
    expect(client.requestCount()).toBe(3);
  });

  describe("trace of the repeat (RID-1, RID-3)", () => {
    test("RID-1 S9 two hops: the empty one without a repeat key, the second with repeat: true", async () => {
      const { client, events } = traceSetup([emptyWithCookie(), page("<html>ok</html>")]);
      await client.get(`${BASE}/team?id=1`);
      expect(events).toEqual([
        {
          kind: "hop",
          hop: 0,
          path: "/team?id",
          status: 200,
          contentType: null,
          bytes: 0,
          setCookie: true,
          location: null,
          headers: ["set-cookie"],
          cookies: ["sid"],
        },
        {
          kind: "hop",
          hop: 1,
          path: "/team?id",
          status: 200,
          contentType: null,
          bytes: "<html>ok</html>".length,
          setCookie: false,
          location: null,
          headers: [],
          cookies: [],
          repeat: true,
        },
      ]);
      expect(events[0]).not.toHaveProperty("repeat");
    });

    test("RID-1 S10 an empty repeat reports both hops, the second with repeat: true", async () => {
      const { client, events } = traceSetup([emptyWithCookie(), emptyWithCookie("SID=def")]);
      await client.get(`${BASE}/a`);
      expect(events).toMatchObject([
        { kind: "hop", hop: 0, bytes: 0, setCookie: true },
        { kind: "hop", hop: 1, bytes: 0, setCookie: true, repeat: true },
      ]);
      expect(events[0]).not.toHaveProperty("repeat");
    });

    test("RID-1 S11 a 403 on the repeat is reported with repeat: true and the client still reports blocked", async () => {
      const { client, events } = traceSetup([emptyWithCookie(), new Response("no", { status: 403 })]);
      expect(await reasonOf(client.get(`${BASE}/a`))).toBe("blocked");
      expect(events).toMatchObject([{ kind: "hop", hop: 0 }, { kind: "hop", hop: 1, status: 403, repeat: true }]);
    });

    test("RID-1 S12 an import without a repeat never carries a repeat key", async () => {
      const { client, events } = traceSetup([redirect("/b"), page("<html>b</html>"), page("<html>c</html>")]);
      await client.get(`${BASE}/a`);
      await client.get(`${BASE}/c`);
      expect(events).toHaveLength(3);
      for (const event of events) expect(event).not.toHaveProperty("repeat");
    });

    test("RID-1 S13 a redirect chain with a repeat still has one hop event per response, and only the repeat is flagged", async () => {
      const { client, events, calls } = traceSetup([redirect("/b"), emptyWithCookie(), redirect("/c"), page()]);
      await client.get(`${BASE}/a`);
      expect(events).toHaveLength(calls.length);
      expect(events.map((e) => (e.kind === "hop" ? [e.hop, e.path, "repeat" in e] : e.kind))).toEqual([
        [0, "/a", false],
        [1, "/b", false],
        [2, "/b", true],
        [3, "/c", false],
      ]);
    });

    test("RID-3 S6/S7/S8 every key is allowlisted, repeat is true and hop-only, and no cookie text appears", async () => {
      const scenarios: Array<Array<Response | Error>> = [
        [emptyWithCookie("sid=SECRET; Path=/"), page()],
        [emptyWithCookie("sid=SECRET; Path=/"), emptyWithCookie("sid=SECRET2; Path=/")],
        [emptyWithCookie("sid=SECRET; Path=/"), new Response("no", { status: 403 })],
        [emptyWithCookie("sid=SECRET; Path=/"), new TypeError("fetch failed")],
      ];
      const allowed: Record<RfafTraceEvent["kind"], string[]> = {
        hop: [
          "kind",
          "hop",
          "path",
          "status",
          "contentType",
          "bytes",
          "setCookie",
          "location",
          "locationHost",
          "repeat",
          "headers",
          "cookies",
          "headerValues",
        ],
        transport: ["kind", "hop", "path", "error", "code"],
        parse: ["kind", "parser", "reason", "title", "markers", "rounds", "matches"],
      };
      const events: RfafTraceEvent[] = [];
      for (const responses of scenarios) {
        const run = traceSetup(responses);
        await run.client.get(`${BASE}/a`).catch(() => undefined);
        events.push(...run.events);
      }
      expect(events.some((event) => event.kind === "hop" && event.repeat === true)).toBe(true);
      expect(events.some((event) => event.kind === "transport")).toBe(true);
      for (const event of events) {
        for (const key of Object.keys(event)) expect(allowed[event.kind]).toContain(key);
        if ("repeat" in event) {
          expect(event.kind).toBe("hop");
          expect(typeof (event as { repeat: unknown }).repeat).toBe("boolean");
          expect((event as { repeat: unknown }).repeat).toBe(true);
        }
      }
      expect(JSON.stringify(events)).not.toMatch(/SECRET/i);
      for (const event of events) if (event.kind === "hop") expect(event.cookies.every((name) => name === "sid")).toBe(true);
    });
  });
});

describe("RID-1 RID-3 RID-9 response fingerprint (step 3.6, D-55)", () => {
  const NAME = /^[a-z0-9_.-]{1,40}$/;

  function traceSetup(responses: Array<Response | Error>) {
    const base = setup(responses);
    const events: RfafTraceEvent[] = [];
    const client = createRfafClient({ ...base.deps, onTrace: (event) => events.push(event) });
    return { ...base, client, events };
  }

  const withCookies = (init: ResponseInit, body: BodyInit | null, cookies: string[], headers: Record<string, string> = {}) => {
    const all = new Headers(headers);
    for (const cookie of cookies) all.append("Set-Cookie", cookie);
    return new Response(body, { ...init, headers: all });
  };
  const hopsOf = (events: RfafTraceEvent[]) => events.filter((event) => event.kind === "hop");

  test("RID-1 S14 a plain 200 carries sorted header names, the cookie name and the closed header values", async () => {
    const { client, events } = traceSetup([
      withCookies({ status: 200 }, "<html>ok</html>", ["sid=abc; Path=/"], {
        "Content-Type": "text/html",
        Server: "Vercel",
        "Content-Length": "1234",
      }),
    ]);
    await client.get(`${BASE}/a`);
    expect(events).toEqual([
      expect.objectContaining({
        kind: "hop",
        status: 200,
        headers: ["content-length", "content-type", "server", "set-cookie"],
        cookies: ["sid"],
        headerValues: { server: "vercel", "content-length": "1234" },
      }),
    ]);
  });

  test("RID-1 S15 the empty session hop and the repeat hop each describe their own response", async () => {
    const { client, events } = traceSetup([
      withCookies({ status: 200 }, new Uint8Array(0), ["SID=abc"], { Server: "edge-a" }),
      withCookies({ status: 200 }, "<html>ok</html>", [], { "Content-Type": "text/html", "X-Cache": "HIT" }),
    ]);
    await client.get(`${BASE}/a`);
    expect(events).toEqual([
      expect.objectContaining({ hop: 0, headers: ["server", "set-cookie"], cookies: ["sid"], headerValues: { server: "edge-a" } }),
      expect.objectContaining({ hop: 1, repeat: true, headers: ["content-type", "x-cache"], cookies: [], headerValues: { "x-cache": "hit" } }),
    ]);
    expect(events[0]).not.toHaveProperty("repeat");
  });

  test.each([
    [403, "blocked"],
    [429, "blocked"],
    [503, "unavailable"],
  ])("RID-1 S16 a %i carries the fingerprint and the client still reports the same reason", async (status, reason) => {
    const { client, events } = traceSetup([withCookies({ status }, "no", ["sid=1"], { Server: "Nginx", "X-Foo": "bar" })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe(reason);
    expect(events).toEqual([
      expect.objectContaining({ status, headers: expect.arrayContaining(["server", "x-foo"]), cookies: ["sid"], headerValues: { server: "nginx" } }),
    ]);
  });

  test("RID-1 S17 a redirect hop carries the fingerprint and is followed as before", async () => {
    const { client, events, calls } = traceSetup([
      withCookies({ status: 302 }, null, ["a=1"], { Location: "/login?returnUrl=%2Fprivate", Via: "1.1 Edge" }),
      withCookies({ status: 200 }, "<html>ok</html>", [], { Server: "origin" }),
    ]);
    await client.get(`${BASE}/a`);
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/a`, `${BASE}/login?returnUrl=%2Fprivate`]);
    expect(events).toEqual([
      expect.objectContaining({ hop: 0, status: 302, location: "/login?returnUrl", headers: ["location", "set-cookie", "via"], cookies: ["a"], headerValues: { via: "1.1 edge" } }),
      expect.objectContaining({ hop: 1, status: 200, headers: ["content-type", "server"], cookies: [], headerValues: { server: "origin" } }),
    ]);
  });

  test("RID-1 S18 transport and parse events never carry the fingerprint keys", async () => {
    const { client, events } = traceSetup([new TypeError("fetch failed", { cause: { code: "ECONNRESET" } })]);
    await reasonOf(client.get(`${BASE}/a`));
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe("transport");
    for (const key of ["headers", "cookies", "headerValues"]) expect(events[0]).not.toHaveProperty(key);
    const parse: RfafTraceEvent = { kind: "parse", parser: "squad", reason: "unexpected-page", title: null, markers: { tables: 0, forms: 0, passwordInputs: 0, teamNameSpan: false, playersTable: false, jornadaTables: 0 } };
    for (const key of ["headers", "cookies", "headerValues"]) expect(parse).not.toHaveProperty(key);
  });

  test("RID-1 S19 no Set-Cookie and no allowed value: cookies is [], headers is not, headerValues is absent", async () => {
    const { client, events } = traceSetup([withCookies({ status: 200 }, "<html>ok</html>", [], { "Content-Type": "text/html", "X-Other": "1" })]);
    await client.get(`${BASE}/a`);
    const hop = hopsOf(events)[0] as Extract<RfafTraceEvent, { kind: "hop" }>;
    expect(hop.cookies).toEqual([]);
    expect(hop.headers).toEqual(["content-type", "x-other"]);
    expect(hop).not.toHaveProperty("headerValues");
  });

  test("RID-1 S20 the same page, statuses and request counts as without a trace", async () => {
    const make = () => [
      withCookies({ status: 302 }, null, ["a=1"], { Location: "/b" }),
      withCookies({ status: 200 }, new Uint8Array(0), ["SID=1"], { Server: "x" }),
      withCookies({ status: 200 }, "<html>done</html>", [], { Server: "y" }),
    ];
    const plain = setup(make());
    const traced = traceSetup(make());
    expect(await traced.client.get(`${BASE}/a`)).toEqual(await plain.client.get(`${BASE}/a`));
    expect(traced.client.requestCount()).toBe(plain.client.requestCount());
    expect(traced.client.requestCount()).toBe(3);
  });

  test("RID-9 S5 a headers iterator or a value read that throws changes neither the page nor the error", async () => {
    const explode = (response: Response, method: "keys" | "get") => {
      const original = response.headers[method].bind(response.headers) as (name?: string) => unknown;
      Object.defineProperty(response.headers, method, {
        value: (name?: string) => {
          if (method === "get" && (name === "content-type" || name === "location")) return original(name);
          throw new Error("headers exploded");
        },
      });
      return response;
    };
    const ok = traceSetup([explode(withCookies({ status: 200 }, "<html>ok</html>", ["sid=1"], { Server: "x" }), "keys")]);
    expect((await ok.client.get(`${BASE}/a`)).body).toBe("<html>ok</html>");
    expect(ok.client.requestCount()).toBe(1);
    const values = traceSetup([explode(withCookies({ status: 200 }, "<html>ok</html>", [], { Server: "x" }), "get")]);
    expect((await values.client.get(`${BASE}/a`)).body).toBe("<html>ok</html>");
    const blocked = traceSetup([explode(new Response("no", { status: 403 }), "keys")]);
    expect(await reasonOf(blocked.client.get(`${BASE}/a`))).toBe("blocked");
    expect(blocked.client.requestCount()).toBe(1);
  });

  test("RID-3 S13 S14 S15 S16 no cookie value, attribute, unlisted header value or contact reaches the line", async () => {
    const { client, events } = traceSetup([
      withCookies(
        { status: 503 },
        "down",
        ["sid=SECRET123; Path=/private; Domain=internal.example; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Max-Age=999; Secure; HttpOnly; SameSite=Strict"],
        {
          "X-Secret": "TOPSECRET",
          "X-Request-Id": "ABC-SECRET-1",
          Authorization: "Bearer TOPSECRET",
          Server: CONTACT,
        },
      ),
    ]);
    await reasonOf(client.get(`${BASE}/a`));
    const hop = hopsOf(events)[0] as Extract<RfafTraceEvent, { kind: "hop" }>;
    expect(hop.cookies).toEqual(["sid"]);
    expect(hop.headerValues).toEqual({ server: "invalid" });
    const line = JSON.stringify(events);
    expect(line).not.toMatch(/SECRET123|\/private|internal\.example|2026|999|strict|TOPSECRET|ABC-SECRET|Bearer|club|example\.test|@/i);
    expect(line).not.toMatch(/automated-client|gestiona-equipo/);
  });

  test("RID-3 S20 every emitted key and every name is allowlisted, and the fingerprint is hop-only", async () => {
    const runs = [
      traceSetup([withCookies({ status: 200 }, "<html>ok</html>", ["sid=1"], { Server: "a", "CF-Ray": "r-1", "Content-Length": "9", "X-Cache": "HIT", "X-Served-By": "c", Via: "v", "X-Powered-By": "n" })]),
      traceSetup([withCookies({ status: 200 }, new Uint8Array(0), ["SID=1"]), withCookies({ status: 403 }, "no", [])]),
      traceSetup([new TypeError("fetch failed")]),
    ];
    const events: RfafTraceEvent[] = [];
    for (const run of runs) {
      await run.client.get(`${BASE}/a`).catch(() => undefined);
      events.push(...run.events);
    }
    expect(hopsOf(events).length).toBeGreaterThan(2);
    for (const event of events) {
      if (event.kind !== "hop") {
        for (const key of ["headers", "cookies", "headerValues"]) expect(event).not.toHaveProperty(key);
        continue;
      }
      for (const name of [...event.headers, ...event.cookies]) expect(name).toMatch(NAME);
      for (const key of Object.keys(event.headerValues ?? {})) expect(HEADER_VALUE_NAMES as readonly string[]).toContain(key);
    }
    const full = hopsOf(events)[0] as Extract<RfafTraceEvent, { kind: "hop" }>;
    expect(Object.keys(full.headerValues ?? {}).sort()).toEqual([...HEADER_VALUE_NAMES].sort());
  });
});
