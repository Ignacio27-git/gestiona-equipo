// @vitest-environment node
import { describe, expect, test } from "vitest";

import { readRepoFile, repoFileExists } from "./helpers/repo";

const PATH = "public/offline.html";

describe("public/offline.html (R-OS-11)", () => {
  test("exists", () => {
    expect(repoFileExists(PATH)).toBe(true);
  });

  test("is Spanish, with the exact copy and a retry button", () => {
    const html = readRepoFile(PATH);
    expect(html).toMatch(/<html lang="es"/);
    expect(html).toContain("<title>Sin conexión</title>");
    expect(html).toContain("<h1>Sin conexión</h1>");
    expect(html).toContain("Esta página no está guardada en el dispositivo. Ábrela una vez con conexión para tenerla sin cobertura.");
    expect(html).toMatch(/<button[^>]*>Reintentar<\/button>/);
    expect(html).toContain("location.reload()");
  });

  test("is self-contained: no external or sub-resource references", () => {
    const html = readRepoFile(PATH);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/<script[^>]*\ssrc=/i);
    expect(html).not.toMatch(/<img[^>]*\ssrc=/i);
    expect(html).not.toMatch(/url\(/i);
    expect(html).not.toMatch(/@import/i);
    expect(html).toMatch(/<style>[\s\S]+<\/style>/);
  });

  test("uses the Estadio dark board colour and respects the safe areas", () => {
    const html = readRepoFile(PATH);
    expect(html).toContain("#0d1626");
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(html).toContain(`env(safe-area-inset-${side}`);
    }
  });

  test("carries no private data", () => {
    expect(readRepoFile(PATH)).not.toMatch(/equipos\/|partidos|jugador/i);
  });
});
