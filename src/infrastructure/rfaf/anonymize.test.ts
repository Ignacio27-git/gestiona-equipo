// @vitest-environment node
import { describe, expect, test } from "vitest";

import { createAnonymizer, type AnonymizeConfig } from "./anonymize";
import { decodeLatin9, encodeLatin9 } from "./decode";

const CONFIG: AnonymizeConfig = {
  personSelectors: [
    { selector: "td.jugador", kind: "player" },
    { selector: "td.arbitro", kind: "staff" },
    { selector: "td.delegado", kind: "staff" },
    { selector: "td.entrenador", kind: "staff" },
  ],
  personIdParams: ["idJugador", "idPersona"],
  sessionParams: ["jsessionid", "sid"],
};

function page(rows: string): string {
  return `<html><body><table>${rows}</table></body></html>`;
}

describe("player and staff names (TI-7, P3)", () => {
  test("replaces names with sequential placeholders in text, attributes and links", () => {
    const html = page(
      '<tr><td class="jugador" title="Zacarías Ñúñez"><a href="/j?n=Zacar%C3%ADas%20%C3%91%C3%BA%C3%B1ez">Zacarías Ñúñez</a></td><td>7</td></tr>' +
        '<tr><td class="jugador">Beatriz Pérez</td><td>9</td></tr>',
    );
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).toContain('<td class="jugador" title="Player 01"><a href="/j?n=Player%2001">Player 01</a></td><td>7</td>');
    expect(out).toContain('<td class="jugador">Player 02</td><td>9</td>');
    expect(out).not.toMatch(/Zacar|Ñú|Beatriz|Pérez/);
  });

  test("matches case, accent, entity and URL-encoding variants of the same person", () => {
    const html = page(
      '<tr><td class="jugador">Zacarías Ñúñez</td></tr>' +
        "<tr><td>ZACARIAS NUNEZ</td><td>zacar&iacute;as  &Ntilde;&uacute;&ntilde;ez</td>" +
        '<td><a href="/x?q=Zacar%EDas+%D1%FA%F1ez">v</a><a href="/y/Zacar%c3%adas%20%c3%91%c3%ba%c3%b1ez">w</a></td></tr>',
    );
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).not.toMatch(/zacar|nunez|%ED|%c3/i);
    expect(out.match(/Player 01/g)).toHaveLength(3);
    expect(out).toContain("q=Player%2001");
    expect(out).toContain("/y/Player%2001");
  });

  test("does not touch longer words that merely contain a name", () => {
    const html = page('<tr><td class="jugador">Leo</td></tr><tr><td>Leonor FC and Leo</td></tr>');
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).toContain("Leonor FC and Player 01");
  });

  test("anonymizes referees, delegates and coaches as Staff NN with their own counter", () => {
    const html = page(
      '<tr><td class="jugador">Ana Gil</td><td class="arbitro">Rosa Mena</td><td class="delegado">Pablo Soto</td><td class="entrenador">Rosa Mena</td></tr>',
    );
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).toContain('<td class="jugador">Player 01</td>');
    expect(out).toContain('<td class="arbitro">Staff 01</td><td class="delegado">Staff 02</td><td class="entrenador">Staff 01</td>');
  });

  test("keeps club names and shirt numbers", () => {
    const html = page(
      '<tr><td class="club">Ñandú CF Benjamín</td><td class="jugador">Ana Gil</td><td class="dorsal">10</td></tr>',
    );
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).toContain('<td class="club">Ñandú CF Benjamín</td>');
    expect(out).toContain('<td class="dorsal">10</td>');
  });

  test("a name learned on one page is replaced on every page, with stable numbering", () => {
    const first = page("<tr><td>Ana Gil juega</td></tr>");
    const second = page('<tr><td class="jugador">Ana Gil</td></tr><tr><td class="jugador">Eva Rey</td></tr>');
    const [one, two] = createAnonymizer(CONFIG).anonymizeAll([first, second]) as [string, string];
    expect(one).toContain("Player 01 juega");
    expect(two).toContain("Player 01");
    expect(two).toContain("Player 02");
  });

  test("a page without persons is returned unchanged", () => {
    const html = page('<tr><td class="club">Real Club</td></tr>');
    expect(createAnonymizer(CONFIG).anonymizeAll([html])).toEqual([html]);
  });
});

describe("ids and session data", () => {
  test("person id parameters get stable fake sequential values", () => {
    const html = page(
      '<tr><td class="jugador"><a href="/f?idJugador=88123&amp;x=1">Ana Gil</a></td></tr>' +
        '<tr><td class="jugador"><a href="/f?x=1&idPersona=55">Eva Rey</a></td></tr>' +
        '<tr><td><a href="/g?idJugador=88123">again</a></td></tr>',
    );
    const out = createAnonymizer(CONFIG).anonymizeAll([html])[0] as string;
    expect(out).toContain('href="/f?idJugador=1001&amp;x=1"');
    expect(out).toContain('href="/f?x=1&idPersona=1002"');
    expect(out).toContain('href="/g?idJugador=1001"');
    expect(out).not.toMatch(/88123|=55/);
  });

  test.each([
    ["path parameter", '<a href="/p;jsessionid=ABC123.node1?x=1">a</a>', '<a href="/p?x=1">a</a>'],
    ["first query parameter", '<a href="/p?jsessionid=ABC&x=1">a</a>', '<a href="/p?x=1">a</a>'],
    ["middle query parameter", '<a href="/p?a=1&sid=XYZ&b=2">a</a>', '<a href="/p?a=1&b=2">a</a>'],
    ["last parameter with entities", '<a href="/p?a=1&amp;sid=XYZ">a</a>', '<a href="/p?a=1">a</a>'],
    ["only parameter", '<a href="/p?sid=XYZ">a</a>', '<a href="/p">a</a>'],
  ])("strips session ids from a %s", (_name, input, expected) => {
    expect(createAnonymizer(CONFIG).anonymizeAll([page(input)])[0]).toBe(page(expected));
  });
});

describe("bytes round trip (ISO-8859-15)", () => {
  test("re-encodes as latin9 keeping accents and enye of club names", () => {
    const html = page('<tr><td class="club">Peña Ñandú €</td><td class="jugador">Zacarías Ñúñez</td></tr>');
    const [bytes] = createAnonymizer(CONFIG).anonymizeBytes([encodeLatin9(html)]) as [Uint8Array];
    const text = decodeLatin9(bytes);
    expect(text).toContain("Peña Ñandú €");
    expect(text).toContain('<td class="jugador">Player 01</td>');
    expect([...bytes]).toContain(0xd1);
    expect([...bytes]).toContain(0xa4);
    expect(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)).toThrow();
  });
});

describe("contact data redactions (rule 11)", () => {
  const withRedactions: AnonymizeConfig = {
    ...CONFIG,
    redactions: [
      { pattern: /[\w.+-]+@(?!rfaf\.es\b)[\w-]+(?:\.[\w-]+)+/g, replacement: "contact@example.test" },
      { pattern: /(?<!\d)[6-9]\d{8}(?!\d)/g, replacement: "600000000" },
    ],
  };

  test("replaces private emails and phone numbers but keeps institutional emails and public codes", () => {
    const html = page(
      "<tr><td>Email: ana.gil@gmail.com</td><td>Tel: 628642384</td><td>Fax: 958322557</td>" +
        '<td><a href="/x?c=1000119&e=45111796">federacion@rfaf.es</a></td></tr>',
    );
    const out = createAnonymizer(withRedactions).anonymizeAll([html])[0] as string;
    expect(out).toContain("Email: contact@example.test");
    expect(out).toContain("Tel: 600000000");
    expect(out).toContain("Fax: 600000000");
    expect(out).toContain("federacion@rfaf.es");
    expect(out).toContain("c=1000119&e=45111796");
    expect(out).not.toMatch(/gil@gmail|628642384|958322557/);
  });

  test("without redactions the config behaves as before", () => {
    const html = page("<tr><td>ana.gil@gmail.com</td></tr>");
    expect(createAnonymizer(CONFIG).anonymizeAll([html])[0]).toBe(html);
  });
});
