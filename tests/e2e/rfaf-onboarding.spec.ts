import { expect, test, type Page } from "@playwright/test";

import { ADMIN_ACCOUNT, COACH_WITH_TEAM, type Account } from "./support/accounts";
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
