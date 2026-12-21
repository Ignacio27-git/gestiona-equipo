import { releaseRecordingAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";

/**
 * Release of the recording claim when the coach leaves the console (MRC-7, PD-8). A Route Handler, not a Server
 * Action: the console calls it with `navigator.sendBeacon` on `pagehide` and with a `keepalive` `fetch` when it leaves
 * through the app, so it can still be sent while the page unloads and never queues behind a navigation (R4.17). It runs the same use case as the action (session, team member, ended match,
 * holder and epoch), takes team and match from the URL and answers the action's own JSON, with a status for the
 * kind of refusal. The Origin check stands in for the one Server Actions do themselves: browsers send Origin on every
 * POST (sendBeacon and keepalive fetch included), so a request without it is refused.
 */
export async function POST(request: Request, { params }: { params: Promise<{ teamId: string; matchId: string }> }): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return Response.json({ ok: false, code: "datos-invalidos" }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, code: "datos-invalidos", message: "", retryable: false }, { status: 400 });
  }
  const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const { teamId, matchId } = await params;

  let result;
  try {
    result = await releaseRecordingAction({ teamId, matchId, deviceId: input.deviceId, epoch: input.epoch });
  } catch {
    return Response.json({ ok: false, code: "no-disponible", message: "", retryable: true }, { status: 503 });
  }
  return Response.json(result, { status: result.ok ? 200 : statusOf(result.code) });
}

function statusOf(code: string): number {
  switch (code) {
    case "partido-reservado":
    case "partido-no-terminado":
      return 409;
    case "sin-sesion":
      return 401;
    case "datos-invalidos":
      return 400;
    default:
      return 503;
  }
}
