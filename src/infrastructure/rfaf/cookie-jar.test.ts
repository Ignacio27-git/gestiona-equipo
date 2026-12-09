// @vitest-environment node
import { describe, expect, test } from "vitest";

import { createCookieJar } from "./cookie-jar";

describe("cookie jar (RP-7)", () => {
  test("S1 captures name=value from Set-Cookie and sends it back", () => {
    const jar = createCookieJar();
    jar.capture(["SID=abc; Path=/; HttpOnly"]);
    expect(jar.header()).toBe("SID=abc");
  });

  test("S2 a later Set-Cookie overwrites the same name and keeps other cookies", () => {
    const jar = createCookieJar();
    jar.capture(["SID=abc; Path=/", "LANG=es"]);
    jar.capture(["SID=def; Path=/"]);
    expect(jar.header()).toBe("SID=def; LANG=es");
  });

  test("S4 a new jar starts empty and has no header", () => {
    const first = createCookieJar();
    first.capture(["SID=abc"]);
    expect(createCookieJar().header()).toBeNull();
  });

  test("ignores malformed entries and keeps values containing =", () => {
    const jar = createCookieJar();
    jar.capture(["", "garbage", "T=a=b; Path=/"]);
    expect(jar.header()).toBe("T=a=b");
  });
});
