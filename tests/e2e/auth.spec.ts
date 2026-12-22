import { expect, test, type Page } from "@playwright/test";

import {
  adminClient,
  COACH_WITH_TEAM,
  COACH_WITHOUT_TEAM,
  ensureCoach,
  localEnv,
  PASSWORD,
  TEAM_NAME,
  type Account,
} from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (the account fixtures come from global-setup); a deployed target skips it.
test.skip(resolveE2eTarget(process.env).remote, "auth e2e runs against the local Supabase stack only");

const GENERIC_ERROR = "Correo o contraseña incorrectos.";

// Next also renders a route announcer with role="alert"; the form error is the one with text.
const formError = (page: Page) => page.getByRole("alert").filter({ hasText: GENERIC_ERROR });

async function signIn(page: Page, account: Pick<Account, "email" | "password">) {
  await page.getByLabel("Correo").fill(account.email);
  await page.getByLabel("Contraseña").fill(account.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("the home page sends an anonymous visitor to login through my teams", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/entrar\?next=%2Fequipos$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("after the home redirect, signing in lands on my teams", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fequipos$/);

  await signIn(page, COACH_WITH_TEAM);

  await expect(page).toHaveURL(/\/equipos$/);
});

test("a signed-in visitor of the home page lands on my teams", async ({ page }) => {
  await page.goto("/entrar");
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);

  await page.goto("/");

  await expect(page).toHaveURL(/\/equipos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mis equipos" })).toBeVisible();
});

test("an anonymous visitor of my teams is sent to login and returns after signing in", async ({ page }) => {
  await page.goto("/equipos");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fequipos$/);

  await signIn(page, COACH_WITH_TEAM);

  await expect(page).toHaveURL(/\/equipos$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mis equipos" })).toBeVisible();
  await expect(page.getByText(TEAM_NAME)).toBeVisible();
  await expect(page.getByText("Fútbol 7 · 2 × 30 min")).toBeVisible();
});

test("a coach without teams sees the empty state", async ({ page }) => {
  await page.goto("/entrar");
  await signIn(page, COACH_WITHOUT_TEAM);

  await expect(page.getByText("Todavía no tienes equipos")).toBeVisible();
  await expect(page.getByText(TEAM_NAME)).toHaveCount(0);
});

test("a wrong password and an unknown email show the same generic error", async ({ page }) => {
  await page.goto("/entrar");
  await signIn(page, { email: COACH_WITH_TEAM.email, password: "wrong-password-1" });
  await expect(formError(page)).toHaveText(GENERIC_ERROR);
  await expect(page.getByLabel("Correo")).toHaveValue(COACH_WITH_TEAM.email);

  await signIn(page, { email: "nobody.e2e@club.test", password: PASSWORD });
  await expect(formError(page)).toHaveText(GENERIC_ERROR);
  await expect(page).toHaveURL(/\/entrar/);
});

test("session cookies are HttpOnly and the browser never talks to Supabase", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => requested.push(request.url()));
  await page.goto("/entrar");
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);

  const cookies = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  expect(cookies.every((cookie) => cookie.httpOnly)).toBe(true);
  expect(requested.filter((url) => url.includes(":54321") || url.includes("supabase"))).toEqual([]);
});

test("an authenticated visitor of login is sent to my teams", async ({ page }) => {
  await page.goto("/entrar");
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);

  await page.goto("/entrar");

  await expect(page).toHaveURL(/\/equipos$/);
});

test("logout ends the session: my teams redirects to login again", async ({ page }) => {
  await page.goto("/entrar");
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);

  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.goto("/equipos");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fequipos$/);
});

test("a hostile next parameter never leaves this site", async ({ page, baseURL }) => {
  await page.goto("/entrar?next=//evil.example/equipos");
  await signIn(page, COACH_WITH_TEAM);

  await expect(page).toHaveURL(`${baseURL}/equipos`);
});

test("a deactivated coach cannot sign in or refresh an existing session (S-AS-8)", async ({ page, request }) => {
  const env = localEnv();
  const admin = adminClient(env);
  const account: Account = {
    email: `baja-${Date.now()}.e2e@club.test`,
    displayName: "Baja E2E",
    password: PASSWORD,
  };
  const userId = await ensureCoach(admin, account);
  const tokenUrl = `${env.SUPABASE_URL}/auth/v1/token`;
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" };

  const session = await request.post(`${tokenUrl}?grant_type=password`, {
    headers,
    data: { email: account.email, password: account.password },
  });
  expect(session.ok()).toBe(true);
  const { refresh_token: refreshToken } = (await session.json()) as { refresh_token: string };

  const banned = await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  expect(banned.error).toBeNull();

  const refreshed = await request.post(`${tokenUrl}?grant_type=refresh_token`, {
    headers,
    data: { refresh_token: refreshToken },
  });
  expect(refreshed.ok()).toBe(false);

  await page.goto("/entrar");
  await signIn(page, account);
  await expect(formError(page)).toHaveText(GENERIC_ERROR);
  await expect(page).toHaveURL(/\/entrar/);
});
