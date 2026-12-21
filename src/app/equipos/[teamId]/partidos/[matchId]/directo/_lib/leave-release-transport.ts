import type { ReleaseTransportResult } from "@/application/match/release-on-leave";
import type { RecordingFence } from "@/application/match/recording-claim";

/** Sends the release of one match's claim; never throws and may never answer (the page can be gone). */
export type LeaveReleaseSender = (matchId: string, fence: RecordingFence, context?: { readonly unloading: boolean }) => Promise<ReleaseTransportResult>;

const UNAVAILABLE: ReleaseTransportResult = { ok: false, reason: "unavailable" };

/**
 * The network side of the release on leaving the console (MRC-7, PD-8), to the release route handler. Server Actions
 * cannot be used: Next dispatches them one at a time per client, so a release would queue behind or in front of the
 * navigation it must never block (R4.17, S71.1), and their request is cancelled when the page unloads.
 * - Closing or reloading (`pagehide`): `navigator.sendBeacon`, which the browser sends after the page is gone. A `fetch`
 *   with `keepalive` was tried first and did not reach the server when leaving through a full navigation in Chromium
 *   with the service worker active (e2e), so the beacon is the unload transport. Nobody is left to read an answer, so
 *   the sender reports it as unknown and the device keeps its local claim as `held`.
 * - Leaving through the app (unmount): `fetch` with `keepalive`, whose answer marks the local claim released.
 */
export function createLeaveReleaseSender(
  teamId: string,
  fetcher: typeof fetch = (...args) => fetch(...args),
  beacon: ((url: string, data: Blob) => boolean) | null = typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" ? (url, data) => navigator.sendBeacon(url, data) : null,
): LeaveReleaseSender {
  return async (matchId, fence, context) => {
    const url = `/equipos/${encodeURIComponent(teamId)}/partidos/${encodeURIComponent(matchId)}/directo/release`;
    try {
      if (context?.unloading === true && beacon !== null) {
        // The page is closing: nobody is left to read an answer, so only the queueing of the request is known.
        const body = new Blob([JSON.stringify({ deviceId: fence.deviceId, epoch: fence.epoch })], { type: "application/json" });
        beacon(url, body);
        return UNAVAILABLE;
      }
      const response = await fetcher(url, {
        method: "POST",
        keepalive: true,
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: fence.deviceId, epoch: fence.epoch }),
      });
      if (response.redirected) return UNAVAILABLE;
      const body: unknown = await response.json();
      return parse(body);
    } catch {
      return UNAVAILABLE;
    }
  };
}

function parse(body: unknown): ReleaseTransportResult {
  if (typeof body !== "object" || body === null || !("ok" in body)) return UNAVAILABLE;
  if (body.ok === true) return { ok: true };
  const code = "code" in body ? body.code : null;
  switch (code) {
    case "partido-reservado":
      return { ok: false, reason: "claim-lost" };
    case "partido-no-terminado":
      return { ok: false, reason: "not-over" };
    case "sin-sesion":
      return { ok: false, reason: "session-expired" };
    default:
      return UNAVAILABLE;
  }
}
