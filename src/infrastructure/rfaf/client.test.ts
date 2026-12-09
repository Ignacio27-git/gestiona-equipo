// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, test, vi } from "vitest";

import { ImporterError } from "@/application/importer/team-importer";

import { createRfafClient, type FetchLike } from "./client";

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
