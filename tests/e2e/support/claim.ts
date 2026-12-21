import { expect, type Page } from "@playwright/test";

import { adminClient, localEnv } from "./accounts";

/** The console's root carries the claim gate state as `data-claim` (opening, claiming, held, read-only, held-by-other, released). */
export const claimGate = (page: Page) => page.locator("[data-claim]");

/** Waits until this device holds the match: the recording controls stay disabled and taps do nothing before that (LC10). */
export async function waitForClaim(page: Page): Promise<void> {
  await expect(claimGate(page)).toHaveAttribute("data-claim", "held");
}

/**
 * An ended match keeps its claim while the console is open (MRC-7, PD-8): every correction uploads under the same claim
 * and «Volver a abrir para corregir» never shows, so the next correction needs no reopening.
 */
export async function expectClaimKept(page: Page): Promise<void> {
  await waitForClaim(page);
  await expect(page.getByRole("button", { name: "Volver a abrir para corregir" })).toHaveCount(0);
}

/** The server's side of a match's claim: who holds it and the epoch (a release clears the holder and keeps the epoch). */
export async function serverClaim(matchId: string): Promise<{ recording_device_id: string | null; recording_epoch: number }> {
  const match = await adminClient(localEnv()).from("matches").select("recording_device_id, recording_epoch").eq("id", matchId).single();
  expect(match.error).toBeNull();
  return match.data as { recording_device_id: string | null; recording_epoch: number };
}

/** The sync chip's «synced» state (ES-9): every event of the device is on the server. */
export const syncedChip = (page: Page) => page.getByText("Sincronizado", { exact: true });
