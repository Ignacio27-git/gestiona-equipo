import { expect, type Page } from "@playwright/test";

/** The console's root carries the claim gate state as `data-claim` (opening, claiming, held, read-only, held-by-other, released). */
export const claimGate = (page: Page) => page.locator("[data-claim]");

/** Waits until this device holds the match: the recording controls stay disabled and taps do nothing before that (LC10). */
export async function waitForClaim(page: Page): Promise<void> {
  await expect(claimGate(page)).toHaveAttribute("data-claim", "held");
}

/**
 * An ended match uploads its corrections and then releases its claim (MRC-7), so the next correction needs
 * «Volver a abrir para corregir» (MRC-8). Waits for the release and reopens the match.
 */
export async function reopenAfterRelease(page: Page): Promise<void> {
  await expect(claimGate(page)).toHaveAttribute("data-claim", "released");
  await page.getByRole("button", { name: "Volver a abrir para corregir" }).click();
  await waitForClaim(page);
}

/** The sync chip's «synced» state (ES-9): every event of the device is on the server. */
export const syncedChip = (page: Page) => page.getByText("Sincronizado", { exact: true });
