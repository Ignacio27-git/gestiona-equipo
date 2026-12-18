import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { ADMIN_ACCOUNT, adminClient, COACH_WITH_TEAM, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Runs only in the `rfaf-unconfigured` project: its server always starts with a blank RFAF_CONTACT, so the importer
// can only answer `misconfigured`. Nothing here may reach rfaf.es. The browser side is observed below; that the
// server sends nothing is guaranteed by the code path (validation first, blank contact before any fetch) and by
// the unit tests of the validator and the composition.
test.skip(resolveE2eTarget(process.env).remote, "the RFAF onboarding e2e runs against the local servers only");

const PAGE_PATH = "/admin/equipos/nuevo/rfaf";
const VALID_CALENDAR =
  "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9";
const VALID_TEAM = "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796";

async function signIn(page: Page, account: Pick<Account, "email" | "password">) {
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(account.email);
  await page.getByLabel("Contraseña").fill(account.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/entrar"));
}

function watchRfafRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith("rfaf.es")) seen.push(request.url());
  });
  return seen;
}

test("a coach is denied the RFAF onboarding page (S-RTO-2)", async ({ page }) => {
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);

  await page.goto(PAGE_PATH);

  await expect(page).toHaveURL(/\/equipos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mis equipos" })).toBeVisible();
});

test("a link from another domain is rejected and the browser asks nothing of the RFAF (S-RTO-5)", async ({ page }) => {
  const rfafRequests = watchRfafRequests(page);
  await signIn(page, ADMIN_ACCOUNT);
  await page.goto(PAGE_PATH);

  await page.getByLabel("Enlace del calendario").fill(VALID_CALENDAR);
  await page.getByLabel("Enlace del equipo").fill("https://evil.example/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1");
  await page.getByRole("button", { name: "Ver vista previa" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "El enlace del equipo no es válido" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Crear equipo" })).toHaveCount(0);
  expect(rfafRequests).toEqual([]);
});

test("valid-looking links on a server without RFAF contact show «RFAF no disponible» and the manual way (S-RTO-18)", async ({ page }) => {
  const rfafRequests = watchRfafRequests(page);
  await signIn(page, ADMIN_ACCOUNT);
  await page.goto(PAGE_PATH);

  await page.getByLabel("Enlace del calendario").fill(VALID_CALENDAR);
  await page.getByLabel("Enlace del equipo").fill(VALID_TEAM);
  await page.getByRole("button", { name: "Ver vista previa" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "RFAF no disponible" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Dar de alta a mano" })).toHaveAttribute("href", "/admin/equipos/nuevo");
  await expect(page.getByRole("button", { name: "Crear equipo" })).toHaveCount(0);
  expect(rfafRequests).toEqual([]);
});

// Team page import (step 3.2) and refresh (step 3.3). The server has a blank RFAF_CONTACT, so an import or a refresh
// ends as «RFAF no disponible» before any request; the happy path is covered by the integration tests (D-45).

/** A throwaway team nobody belongs to; an admin reaches it anyway. Removed by `dispose`. */
async function createLegacyTeam(withSource: boolean) {
  const client = adminClient();
  const created = await client
    .from("teams")
    .insert({ name: `E2E Importer ${randomUUID().slice(0, 8)}`, format: FORMAT_PRESETS.F7 })
    .select("id")
    .single();
  if (created.error) throw new Error(`Could not create the team: ${created.error.message}`);
  const teamId = created.data.id as string;
  if (withSource) {
    const source = await client.from("team_sources").insert({ team_id: teamId, calendar_url: VALID_CALENDAR, team_url: VALID_TEAM });
    if (source.error) throw new Error(`Could not create the source: ${source.error.message}`);
  }
  return {
    teamId,
    count: async (table: "players" | "matches" | "team_sources") => {
      const rows = await client.from(table).select("*", { count: "exact", head: true }).eq("team_id", teamId);
      return rows.count ?? -1;
    },
    dispose: async () => {
      await client.from("teams").delete().eq("id", teamId);
    },
  };
}

test("a coach is sent away from the team admin page and its import (RI-1)", async ({ page }) => {
  const team = await createLegacyTeam(true);
  try {
    await signIn(page, COACH_WITH_TEAM);

    await page.goto(`/admin/equipos/${team.teamId}`);

    await expect(page).toHaveURL(/\/equipos$/);
    await expect(page.getByRole("button", { name: "Importar desde la RFAF" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Actualizar desde la RFAF" })).toHaveCount(0);
  } finally {
    await team.dispose();
  }
});

test("a team with stored links shows only the refresh: «RFAF no disponible» with no request and no rows changed (RR-1, RR-9, RR-15 S3)", async ({ page }) => {
  const rfafRequests = watchRfafRequests(page);
  const team = await createLegacyTeam(true);
  try {
    await signIn(page, ADMIN_ACCOUNT);
    await page.goto(`/admin/equipos/${team.teamId}`);

    await expect(page.getByRole("heading", { level: 2, name: "Actualizar desde la RFAF" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Importar desde la RFAF" })).toHaveCount(0);
    await expect(page.getByLabel("Enlace del calendario")).toHaveCount(0);

    await page.getByRole("button", { name: "Actualizar desde la RFAF" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "RFAF no disponible" })).toHaveCount(1);
    // Focus follows the outcome instead of falling to <body> when the pressed button goes away.
    await expect(page.locator(":focus")).toContainText("RFAF no disponible");
    await expect(page.getByRole("region", { name: "Cambios propuestos" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Confirmar actualización" })).toHaveCount(0);
    expect(rfafRequests).toEqual([]);
    expect([await team.count("players"), await team.count("matches")]).toEqual([0, 0]);
  } finally {
    await team.dispose();
  }
});

test("a legacy team without links shows the links form; invalid links are rejected and nothing is saved (RI-13, RO-1)", async ({ page }) => {
  const rfafRequests = watchRfafRequests(page);
  const team = await createLegacyTeam(false);
  try {
    await signIn(page, ADMIN_ACCOUNT);
    await page.goto(`/admin/equipos/${team.teamId}`);

    await expect(page.getByRole("button", { name: "Importar desde la RFAF" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Actualizar desde la RFAF" })).toHaveCount(0);
    await page.getByLabel("Enlace del calendario").fill(VALID_CALENDAR);
    await page.getByLabel("Enlace del equipo").fill("https://evil.example/pnfg/NPcd/NFG_VisEquipos?Codigo_Equipo=1");
    await page.getByRole("button", { name: "Importar desde la RFAF" }).click();
    await page.getByRole("button", { name: "Confirmar importación" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "El enlace del equipo no es válido" })).toHaveCount(1);
    await expect(page.getByLabel("Enlace del calendario")).toHaveValue(VALID_CALENDAR);
    expect(rfafRequests).toEqual([]);
    expect(await team.count("team_sources")).toBe(0);

    // Valid links on a server without contact: the fetch fails first, so the links are still not saved.
    await page.getByLabel("Enlace del equipo").fill(VALID_TEAM);
    await page.getByRole("button", { name: "Confirmar importación" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "RFAF no disponible" })).toHaveCount(1);
    expect(await team.count("team_sources")).toBe(0);
    expect(rfafRequests).toEqual([]);
  } finally {
    await team.dispose();
  }
});
