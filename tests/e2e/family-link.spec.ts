import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it.
test.skip(resolveE2eTarget(process.env).remote, "family-link e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Familias ${stamp}`;
const COACH: Account = { email: `familias-${stamp}@club.test`, displayName: `E2E Familias ${stamp}`, password: "family-password-1" };
const FUTURE_RIVAL = `Futuro ${stamp}`;
const PAST_RIVAL = `Pasado ${stamp}`;

function dayFromToday(days: number): string {
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** A fresh browser context holds no cookie and no session: what a family member's phone looks like. */
async function familyContext(browser: Browser, baseURL: string): Promise<BrowserContext> {
  return browser.newContext({ ...devices["Pixel 7"], baseURL });
}

const tokenOf = (link: string): string => new URL(link).pathname.replace("/familias/", "");

test.describe.serial("a coach shares the calendar with the families", () => {
  let coachContext: BrowserContext;
  let coach: Page;
  let coachId = "";
  let teamId = "";
  let firstLink = "";
  let secondLink = "";
  let familyUrl = "";

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    const admin = adminClient(localEnv());
    coachId = await ensureCoach(admin, COACH);
    const team = await admin.from("teams").insert({ name: TEAM, format: FORMAT_PRESETS.F7 }).select("id").single();
    expect(team.error).toBeNull();
    teamId = team.data?.id as string;
    const membership = await admin.from("memberships").insert({ team_id: teamId, user_id: coachId });
    expect(membership.error).toBeNull();
    const matches = await admin.from("matches").insert([
      { team_id: teamId, opponent: FUTURE_RIVAL, is_home: true, match_date: dayFromToday(30), kickoff_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), round: 7, competition: "4a Andaluza", format: FORMAT_PRESETS.F7 },
      { team_id: teamId, opponent: PAST_RIVAL, is_home: false, match_date: dayFromToday(-30), format: FORMAT_PRESETS.F7 },
    ]);
    expect(matches.error).toBeNull();

    coachContext = await familyContext(browser, baseURL);
    coach = await coachContext.newPage();
    await coach.goto("/entrar");
    await coach.getByLabel("Correo").fill(COACH.email);
    await coach.getByLabel("Contraseña").fill(COACH.password);
    await coach.getByRole("button", { name: "Entrar" }).click();
    await expect(coach).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.from("teams").delete().eq("name", TEAM);
    await coachContext.close();
  });

  test("the hub leads to the family page, which starts without a link", async () => {
    await coach.goto(`/equipos/${teamId}`);
    await coach.getByRole("link", { name: "Enlace para familias" }).click();
    await expect(coach).toHaveURL(new RegExp(`/equipos/${teamId}/familias$`));
    await expect(coach.getByRole("button", { name: "Crear enlace" })).toBeVisible();
  });

  test("creating the link shows it once, and a reload never shows it again", async () => {
    await coach.getByRole("button", { name: "Crear enlace" }).click();
    const input = coach.getByLabel("Enlace para compartir");
    await expect(input).toBeVisible();
    firstLink = await input.inputValue();
    expect(firstLink).toMatch(/\/familias\/[A-Za-z0-9_-]{43}$/);
    familyUrl = new URL(firstLink).pathname;

    await coach.reload();
    await expect(coach.getByText("Enlace activo")).toBeVisible();
    await expect(coach.getByLabel("Enlace para compartir")).toHaveCount(0);
    await expect(coach.getByRole("button", { name: "Regenerar" })).toBeVisible();

    // Neither the rendered page nor the server HTML (a fresh GET with the coach's cookies) carries the token.
    expect(await coach.content()).not.toContain(tokenOf(firstLink));
    const html = await (await coach.request.get(`/equipos/${teamId}/familias`)).text();
    expect(html).not.toContain(tokenOf(firstLink));
  });

  test("a family opens the link in a fresh context with no cookies: team, sections and the right headers", async ({ browser }, testInfo) => {
    const family = await familyContext(browser, testInfo.project.use.baseURL as string);
    const page = await family.newPage();
    const response = await page.goto(familyUrl);

    expect(response?.status()).toBe(200);
    expect(await family.cookies()).toEqual([]);
    await expect(page.getByRole("heading", { level: 1, name: TEAM })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Próximos" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Jugados" })).toBeVisible();
    await expect(page.getByText(FUTURE_RIVAL)).toBeVisible();
    await expect(page.getByText(PAST_RIVAL)).toBeVisible();
    await expect(page.getByText("Hora por confirmar")).toBeVisible();
    await expect(page.getByText("Jornada 7")).toBeVisible();

    const headers = response?.headers() ?? {};
    expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["cache-control"]).toContain("no-store");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");

    const robots = await family.request.get("/robots.txt");
    expect(await robots.text()).not.toContain("/familias");
    await family.close();
  });

  test("cancelling a regeneration changes nothing, and confirming it kills the old link at once", async ({ browser }, testInfo) => {
    await coach.getByRole("button", { name: "Regenerar" }).click();
    await coach.getByRole("button", { name: "Cancelar" }).click();
    await expect(coach.getByRole("group", { name: "Confirmar regeneración" })).toHaveCount(0);

    const family = await familyContext(browser, testInfo.project.use.baseURL as string);
    expect((await family.request.get(familyUrl)).status()).toBe(200);

    await coach.getByRole("button", { name: "Regenerar" }).click();
    await coach.getByRole("button", { name: "Sí, regenerar" }).click();
    const input = coach.getByLabel("Enlace para compartir");
    await expect(input).toBeVisible();
    secondLink = await input.inputValue();
    expect(tokenOf(secondLink)).not.toBe(tokenOf(firstLink));

    const old = await family.request.get(familyUrl);
    expect(old.status()).toBe(404);
    expect(old.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect((await family.request.get(new URL(secondLink).pathname)).status()).toBe(200);
    // Same answer as for a token that never existed (the page only echoes the requested token back in its payload).
    const unknownToken = "A".repeat(43);
    const unknown = await family.request.get(`/familias/${unknownToken}`);
    expect(unknown.status()).toBe(404);
    expect((await unknown.text()).replaceAll(unknownToken, "TOKEN")).toBe((await old.text()).replaceAll(tokenOf(firstLink), "TOKEN"));
    await family.close();
  });

  test("deactivating with confirmation kills the link, and the page offers to create one again", async ({ browser }, testInfo) => {
    await coach.getByRole("button", { name: "Desactivar enlace" }).click();
    await coach.getByRole("button", { name: "Sí, desactivar" }).click();
    await expect(coach.getByText("Enlace desactivado.")).toBeVisible();
    await expect(coach.getByRole("button", { name: "Crear enlace" })).toBeVisible();

    const family = await familyContext(browser, testInfo.project.use.baseURL as string);
    expect((await family.request.get(new URL(secondLink).pathname)).status()).toBe(404);
    await family.close();
  });
});
