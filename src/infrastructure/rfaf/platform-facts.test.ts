// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parse } from "node-html-parser";
import { describe, expect, test } from "vitest";

// Platform facts the RFAF client relies on (design "unverified APIs").
// The only socket used here is a loopback server: nothing leaves the machine.

describe("platform facts", () => {
  test("Headers.getSetCookie returns every Set-Cookie value separately", () => {
    const headers = new Headers();
    headers.append("Set-Cookie", "SID=abc; Path=/");
    headers.append("Set-Cookie", "LANG=es; Expires=Wed, 21 Oct 2026 07:28:00 GMT");
    expect(headers.getSetCookie()).toEqual([
      "SID=abc; Path=/",
      "LANG=es; Expires=Wed, 21 Oct 2026 07:28:00 GMT",
    ]);
  });

  test('fetch with redirect "manual" exposes the 3xx status, Location and Set-Cookie', async () => {
    const server = createServer((_request, response) => {
      response.statusCode = 302;
      response.setHeader("Location", "/next");
      response.setHeader("Set-Cookie", ["A=1; Path=/", "B=2; Path=/"]);
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/`, { redirect: "manual" });
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/next");
      expect(response.headers.getSetCookie()).toEqual(["A=1; Path=/", "B=2; Path=/"]);
    } finally {
      server.close();
    }
  });

  test("TextDecoder iso-8859-15 maps 0xA4 to the euro sign (not the currency sign)", () => {
    const bytes = Uint8Array.from([0xe1, 0xf1, 0xa4, 0xf3]);
    expect(new TextDecoder("iso-8859-15").decode(bytes)).toBe("áñ€ó");
    expect(new TextDecoder("latin1").decode(bytes)).not.toBe("áñ€ó");
  });

  test("process.loadEnvFile loads a file into process.env", () => {
    const dir = mkdtempSync(join(tmpdir(), "rfaf-env-"));
    const file = join(dir, ".env.test");
    const name = "RFAF_PLATFORM_FACT_PROBE";
    try {
      writeFileSync(file, `${name}=probe-value\n`);
      delete process.env[name];
      process.loadEnvFile(file);
      expect(process.env[name]).toBe("probe-value");
    } finally {
      delete process.env[name];
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("node-html-parser supports the selectors the parsers will use", () => {
    const root = parse(
      '<select id="c"><option value="1">A</option><option value="2" selected>B</option></select>' +
        '<table class="t"><tr><td>1</td><td><a href="/x?id=7">Ann</a></td></tr></table>',
    );
    expect(root.querySelectorAll("select#c option").map((o) => o.getAttribute("value"))).toEqual([
      "1",
      "2",
    ]);
    expect(root.querySelector("option[selected]")?.text).toBe("B");
    expect(root.querySelectorAll("table.t tr td").map((td) => td.text)).toEqual(["1", "Ann"]);
    expect(root.querySelector("td a")?.getAttribute("href")).toBe("/x?id=7");
  });
});
