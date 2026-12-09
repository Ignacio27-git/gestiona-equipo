// @vitest-environment node
import { describe, expect, test } from "vitest";

import { ALLOWED_HOST, MAX_REQUESTS, MIN_INTERVAL_MS, buildUserAgent } from "./request-policy";

describe("request policy constants (D-06)", () => {
  test("throttle, cap and host are the agreed values", () => {
    expect(MIN_INTERVAL_MS).toBe(3000);
    expect(MAX_REQUESTS).toBe(15);
    expect(ALLOWED_HOST).toBe("www.rfaf.es");
  });
});

describe("buildUserAgent (RP-1)", () => {
  test("identifies the app as an automated client and includes the contact", () => {
    const userAgent = buildUserAgent("club@example.test");
    expect(userAgent).toContain("club@example.test");
    expect(userAgent).toMatch(/^gestiona-equipo\/\d+\.\d+ \(/);
  });

  test("does not mimic a browser", () => {
    const userAgent = buildUserAgent("https://club.example.test/contact");
    expect(userAgent).not.toMatch(/Mozilla|Chrome|Safari|Gecko|AppleWebKit/i);
    expect(userAgent).toContain("https://club.example.test/contact");
  });

  test("trims the contact", () => {
    expect(buildUserAgent("  a@b.test \n")).toContain("(a@b.test)");
  });
});
