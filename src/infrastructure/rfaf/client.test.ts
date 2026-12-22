// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, test, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { createRfafClient, type FetchLike } from "./client";
import type { RfafTraceEvent } from "./trace";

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
      },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/challenge|SECRET|token/);
  });

  test("a redirect without a target is reported with a null location", async () => {
    const { client, events } = traceSetup([new Response(null, { status: 302 })]);
    expect(await reasonOf(client.get(`${BASE}/a`))).toBe("unavailable");
    expect(events).toMatchObject([{ kind: "hop", status: 302, location: null }]);
  });

  test("S7 the cookie flag is a boolean and no cookie name or value reaches an event", async () => {
    const { client, events } = traceSetup([
      redirect("/b", { "Set-Cookie": "sid=SECRET; Path=/" }),
      latin9Response("<html>ok</html>"),
    ]);
    await client.get(`${BASE}/a`);
    expect(events.map((e) => (e.kind === "hop" ? e.setCookie : null))).toEqual([true, false]);
    expect(JSON.stringify(events)).not.toMatch(/sid|SECRET/);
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
