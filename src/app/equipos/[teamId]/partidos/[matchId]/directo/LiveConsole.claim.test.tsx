import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";
import type { RecordedEvent } from "@/domain/match";

const { local, actions, router } = vi.hoisted(() => ({
  local: { log: null as LocalEventLog | null },
  actions: {
    claimRecordingAction: vi.fn(),
    takeOverRecordingAction: vi.fn(),
    releaseRecordingAction: vi.fn(),
    pushEventsAction: vi.fn(),
  },
  router: { refresh: vi.fn() },
}));
vi.mock("@/app/_local-store/local-event-log", () => ({ openLocalEventLog: async () => ({ log: local.log!, durable: true }) }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf: vi.fn(async () => new Blob(["pdf"])) }));
vi.mock("@/app/_pwa/OfflineWarmup", () => ({ OfflineWarmup: () => null }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => actions);
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/navigation")>()), useRouter: () => router }));

import { LiveConsole } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/LiveConsole";

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const FORMAT = { playersOnField: 2, periods: 2, periodMinutes: 20, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" as const } } };
const ROSTER = [
  { id: "a", name: "Marta", number: 10, goalkeeper: false, guest: false },
  { id: "b", name: "Nora", number: 1, goalkeeper: true, guest: false },
  { id: "c", name: "Lola", number: 7, goalkeeper: false, guest: false },
];
const LINEUP: RecordedEvent = { id: "l", at: T0, type: "lineup-set", starters: ["a", "b"], bench: ["c"], sequence: 1 };
const START: RecordedEvent = { id: "s", at: T0, type: "period-started", sequence: 2 };
const MATCH_ID = "m1";
const held = (epoch: number) => ({ matchId: MATCH_ID, deviceId: "dev", epoch, status: "held" as const, claimedAt: 1 });
const granted = (epoch: number) => ({ ok: true, claim: { status: "granted", epoch } });
const byOther = (epoch: number) => ({ ok: true, claim: { status: "held-by-other", epoch, claimedAt: "2026-12-21T09:00:00Z", syncedAt: "2026-12-21T10:42:00Z" } });
const refused = { ok: false, code: "no-disponible", message: "", retryable: true };

let onLine = true;

function renderConsole(log: RecordedEvent[] = [LINEUP, START]) {
  return render(
    <LiveConsole
      teamId="t1"
      matchId={MATCH_ID}
      ownName="Benjamín A"
      opponent="Betis"
      isHome
      format={FORMAT}
      roster={ROSTER}
      initialLog={log}
      renderedAt={T0 + 12 * MIN}
      reportMeta={{ date: "2026-12-13", kickoffAt: null, round: 7, competition: "Liga" }}
    />,
  );
}

const claimState = (view: ReturnType<typeof render>) => view.container.firstElementChild?.getAttribute("data-claim");
const rivalGoal = () => screen.getByRole("button", { name: "Gol del rival" });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0 + 12 * MIN);
  local.log = createVolatileLocalEventLog();
  onLine = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => onLine);
  for (const action of Object.values(actions)) action.mockReset();
  router.refresh.mockReset();
  actions.claimRecordingAction.mockResolvedValue(granted(1));
  actions.pushEventsAction.mockResolvedValue(refused);
  actions.releaseRecordingAction.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("LiveConsole claim gate (LC10, MRC-2 to MRC-8)", () => {
  test("a device that already holds the claim records offline at once and never calls the network to do it (S39)", async () => {
    onLine = false;
    await local.log!.setClaim(held(1));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    fireEvent.click(rivalGoal());
    await waitFor(() => expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("0–1"));
    expect(actions.claimRecordingAction).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Sin conexión · 1 evento sin subir");
  });

  test("opening online claims the match, enables the controls and asks the page for the server log (S34)", async () => {
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(actions.claimRecordingAction).toHaveBeenCalledWith(expect.objectContaining({ teamId: "t1", matchId: MATCH_ID }));
    expect(rivalGoal()).toBeEnabled();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  test("offline with no claim the console is read-only: banner, Reintentar, disabled controls and the log still on screen (S38, S70.1)", async () => {
    onLine = false;
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("read-only"));
    expect(screen.getByRole("alert")).toHaveTextContent("Conéctate una vez para reservar este partido en este dispositivo");
    expect(rivalGoal()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pausar el reloj" })).toBeDisabled();
    expect(screen.getByRole("table", { name: "Minutos de cada jugador" })).toHaveTextContent("Marta");
    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–0Betis");
    fireEvent.click(rivalGoal());
    expect(await local.log!.list(MATCH_ID)).toEqual(expect.not.arrayContaining([expect.objectContaining({ type: "opponent-goal-scored" })]));
  });

  test("Reintentar offline only says there is no connection (S38.1)", async () => {
    onLine = false;
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("read-only"));
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(screen.getByText("Sin conexión: no se puede reservar el partido todavía.")).toBeInTheDocument();
    expect(claimState(view)).toBe("read-only");
    expect(actions.claimRecordingAction).not.toHaveBeenCalled();
  });

  test("when the connection returns the claim runs by itself and the controls wake up (S38.2)", async () => {
    onLine = false;
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("read-only"));
    onLine = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(rivalGoal()).toBeEnabled();
    expect(screen.queryByText(/Conéctate una vez/)).not.toBeInTheDocument();
  });

  test("another device holds the match: controls disabled and the takeover offered (S37, S69)", async () => {
    actions.claimRecordingAction.mockResolvedValue(byOther(3));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held-by-other"));
    expect(screen.getByRole("alert")).toHaveTextContent("Otro dispositivo está registrando este partido");
    expect(rivalGoal()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tomar el relevo" })).toBeInTheDocument();
  });

  test("the takeover asks first, shows the last sync, and confirming enables recording (S40, S41, S70)", async () => {
    actions.claimRecordingAction.mockResolvedValue(byOther(3));
    actions.takeOverRecordingAction.mockResolvedValue({ ok: true, epoch: 4 });
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held-by-other"));
    fireEvent.click(screen.getByRole("button", { name: "Tomar el relevo" }));
    const dialog = screen.getByRole("dialog", { name: "Tomar el relevo del partido" });
    expect(dialog).toHaveTextContent("última subida a las");
    expect(screen.queryByRole("button", { name: "Tomar el relevo" })).not.toBeInTheDocument();
    expect(actions.takeOverRecordingAction).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Sí, tomar el relevo" }));
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(actions.takeOverRecordingAction).toHaveBeenCalledWith(expect.objectContaining({ matchId: MATCH_ID, expectedEpoch: 3 }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(rivalGoal()).toBeEnabled();
  });

  test("cancelling the takeover changes nothing (S42)", async () => {
    actions.claimRecordingAction.mockResolvedValue(byOther(3));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held-by-other"));
    fireEvent.click(screen.getByRole("button", { name: "Tomar el relevo" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(claimState(view)).toBe("held-by-other");
    expect(actions.takeOverRecordingAction).not.toHaveBeenCalled();
    expect(rivalGoal()).toBeDisabled();
  });

  test("a claim lost shows the orphans panel, the chip error and no Reintentar; the orphans are outside the score (S45, S45.1)", async () => {
    await local.log!.setClaim(held(1));
    await local.log!.append(MATCH_ID as never, { id: "g1", at: T0 + 13 * MIN, type: "opponent-goal-scored" });
    actions.claimRecordingAction.mockResolvedValue(byOther(2));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held-by-other"));
    const panel = await screen.findByRole("region", { name: "Eventos no subidos (1)" });
    expect(panel).toHaveTextContent("1 evento de este dispositivo no se ha subido porque otro dispositivo lleva el partido");
    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–0Betis");
    expect(screen.getByText("Error: otro dispositivo lleva el partido")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(rivalGoal()).toBeDisabled();
  });

  test("a match released earlier is claimed again silently when opened online (PD-1, S53.3)", async () => {
    await local.log!.setClaim({ ...held(2), status: "released" });
    actions.claimRecordingAction.mockResolvedValue(granted(3));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await local.log!.getClaim(MATCH_ID)).toMatchObject({ epoch: 3, status: "held" });
  });
});

const ENDED: RecordedEvent[] = [
  LINEUP,
  START,
  { id: "p1", at: T0 + 20 * MIN, type: "period-ended", sequence: 3 },
  { id: "p2", at: T0 + 25 * MIN, type: "period-started", sequence: 4 },
  { id: "p3", at: T0 + 45 * MIN, type: "period-ended", sequence: 5 },
];

describe("LiveConsole on an ended match: release on leaving (MRC-7, MRC-8, PD-8)", () => {
  const fetcher = vi.fn();
  beforeEach(() => {
    fetcher.mockReset().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    actions.claimRecordingAction.mockResolvedValue(granted(2));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("with the console open the claim is kept and «Volver a abrir para corregir» never shows (S49.3, S53.4, S70.3)", async () => {
    await local.log!.setClaim(held(2));
    const view = renderConsole(ENDED);
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await screen.findByText("Sincronizado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Volver a abrir para corregir" })).not.toBeInTheDocument();
    expect(rivalGoal()).toBeEnabled();
    expect(fetcher).not.toHaveBeenCalled();
    expect(actions.releaseRecordingAction).not.toHaveBeenCalled();
  });

  test("leaving the console sends the release to the route handler with keepalive and never touches a Server Action (S49, S71.1)", async () => {
    await local.log!.setClaim(held(2));
    const view = renderConsole(ENDED);
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await screen.findByText("Sincronizado")).toBeInTheDocument();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    view.unmount();
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/equipos/t1/partidos/m1/directo/release");
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(JSON.parse(init.body as string)).toEqual({ deviceId: "dev", epoch: 2 });
    expect(actions.releaseRecordingAction).not.toHaveBeenCalled();
    await waitFor(async () => expect((await local.log!.getClaim(MATCH_ID))?.status).toBe("released"));
  });

  test("another tab of this device released it: coming back moves to the reopen state and refuses a correction (PD-8, D1)", async () => {
    await local.log!.setClaim(held(2));
    const view = renderConsole(ENDED);
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await screen.findByText("Sincronizado")).toBeInTheDocument();
    await local.log!.setClaim({ ...held(2), status: "released" });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(claimState(view)).toBe("released"));
    expect(screen.getByText("El partido ha terminado y todo está subido.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Volver a abrir para corregir" })).toBeInTheDocument();
    expect(rivalGoal()).toBeDisabled();
    fireEvent.click(rivalGoal());
    await act(async () => undefined);
    expect(await local.log!.list(MATCH_ID as never)).toEqual(expect.not.arrayContaining([expect.objectContaining({ type: "opponent-goal-scored" })]));
    expect(actions.claimRecordingAction).toHaveBeenCalledTimes(1);
  });

  test("a match that has not ended is not released when leaving (S49.7)", async () => {
    await local.log!.setClaim(held(2));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await screen.findByText("Sincronizado")).toBeInTheDocument();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    view.unmount();
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("LiveConsole mount purge (ES-10)", () => {
  async function settled(matchId: string, claim: "released" | "held") {
    await local.log!.append(matchId as never, { id: `${matchId}-e`, at: 1, type: "clock-paused" });
    await local.log!.markSynced(matchId as never, [{ eventId: `${matchId}-e`, sequence: 1 }], [{ id: `${matchId}-e`, at: 1, type: "clock-paused", sequence: 1 }], 1);
    await local.log!.setClaim({ matchId, deviceId: "dev", epoch: 1, status: claim, claimedAt: 0 });
  }

  test("clears another match that ended, was released and has nothing pending, and keeps the mounted one", async () => {
    await settled("old", "released");
    await settled("running", "held");
    await local.log!.setClaim(held(1));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    await waitFor(async () => expect(await local.log!.list("old" as never)).toEqual([]));
    expect(await local.log!.list("running" as never)).toHaveLength(1);
    expect(await local.log!.list(MATCH_ID as never)).not.toEqual([]);
  });
});

describe("LiveConsole sync chip (LC9, S66)", () => {
  test("shows «Sincronizado» with nothing pending", async () => {
    await local.log!.setClaim(held(1));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    expect(await screen.findByText("Sincronizado")).toBeInTheDocument();
  });

  test("a recorded event waits as «1 evento sin subir» while the server is unreachable and recording never fails (S71)", async () => {
    await local.log!.setClaim(held(1));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    fireEvent.click(rivalGoal());
    expect(await screen.findByText("1 evento sin subir")).toBeInTheDocument();
    expect(screen.queryByText("No se ha podido guardar. Inténtalo de nuevo.")).not.toBeInTheDocument();
  });

  test("a rejected event stalls: the chip names the error and offers Reintentar and Descartar este evento (S7, S70.2)", async () => {
    await local.log!.setClaim(held(1));
    actions.pushEventsAction.mockImplementation(async ({ events }: { events: { id: string }[] }) => ({
      ok: true,
      log: null,
      results: events.map((event, index) =>
        index === 0 ? { eventId: event.id, status: "rejected", reason: "invalid", message: "El servidor no acepta este evento. Reinténtalo o descártalo." } : { eventId: event.id, status: "skipped" },
      ),
    }));
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    fireEvent.click(rivalGoal());
    expect(await screen.findByText("Error al subir")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Descartar este evento" })).toBeInTheDocument();
    expect(rivalGoal()).toBeEnabled();
  });

  test("an expired session keeps the rows and links to sign in (S9.3)", async () => {
    await local.log!.setClaim(held(1));
    actions.pushEventsAction.mockResolvedValue({ ok: false, code: "sin-sesion", message: "", retryable: false });
    const view = renderConsole();
    await waitFor(() => expect(claimState(view)).toBe("held"));
    fireEvent.click(rivalGoal());
    expect(await screen.findByRole("link", { name: "Entrar de nuevo" })).toHaveAttribute("href", expect.stringContaining("/entrar?next="));
  });
});
