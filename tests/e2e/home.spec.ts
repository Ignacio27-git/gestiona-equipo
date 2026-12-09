import { expect, test } from "@playwright/test";

test("home page shows the app name and declares Spanish", { tag: "@smoke" }, async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Gestiona Equipo" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});
