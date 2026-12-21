import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LocalEventLog } from "@/application/match/local-log";
import { createVolatileLocalEventLog } from "@/application/match/volatile-local-log";

const { device, liveMatchFor, notFound, redirect, renderMinutesReportPdf } = vi.hoisted(() => ({
  device: { log: null as LocalEventLog | null },
  liveMatchFor: vi.fn(),
  renderMinutesReportPdf: vi.fn(async () => new Blob(["%PDF-1.3"], { type: "application/pdf" })),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((location: string) => {
    throw new Error(`NEXT_REDIRECT:${location}`);
  }),
}));
vi.mock("@/composition", () => ({ liveMatchFor }));
vi.mock("@/infrastructure/pdf", () => ({ renderMinutesReportPdf }));
vi.mock("next/navigation", () => ({ redirect, notFound, useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/equipos/[teamId]/partidos/[matchId]/directo/actions", () => ({
  claimRecordingAction: vi.fn(async () => ({ ok: true, claim: { status: "granted", epoch: 1 } })),
  takeOverRecordingAction: vi.fn(),
  releaseRecordingAction: vi.fn(),
  pushEventsAction: vi.fn(async () => ({ ok: false, code: "no-disponible", message: "", retryable: true })),
}));
vi.mock("@/app/_pwa/OfflineWarmup", () => ({
  OfflineWarmup: (props: object) => <span data-testid="offline-warmup" data-props={JSON.stringify(props)} />,
}));
vi.mock("@/app/_local-store/local-event-log", () => ({ openLocalEventLog: async () => ({ log: device.log!, durable: true }) }));

import LivePage from "@/app/equipos/[teamId]/partidos/[matchId]/directo/page";

const FORMAT = { playersOnField: 1, periods: 2, periodMinutes: 25, substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" as const } } };
const MATCH = { id: "m1", teamId: "t1", opponent: "Betis", isHome: true, kitId: null, date: "2026-12-20", kickoffAt: null, round: null, competition: null, format: FORMAT };
const MIN = 60_000;
const lineup = { id: "l", at: 0, type: "lineup-set" as const, starters: ["p1"], bench: ["p2"], sequence: 1 };
const start = { id: "s", at: 0, type: "period-started" as const, sequence: 2 };
const LOADED = {
  team: { id: "t1", name: "Benjamín A", format: FORMAT, kits: [], archivedKits: [] },
  match: MATCH,
  log: [lineup, start],
  players: [
    { id: "p1", teamId: "t1", name: "Marta", shirtNumbers: {} },
    { id: "p2", teamId: "t1", name: "Lola", shirtNumbers: {} },
  ],
  archivedPlayers: [],
  guests: [],
  renderedAt: 12 * MIN + 30_000,
};

async function renderPage() {
  const props = {
    params: Promise.resolve({ teamId: "t1", matchId: "m1" }),
    searchParams: Promise.resolve({}),
  } as PageProps<"/equipos/[teamId]/partidos/[matchId]/directo">;
  return render(await LivePage(props));
}

describe("live page", () => {
  beforeEach(() => {
    device.log = createVolatileLocalEventLog();
    liveMatchFor.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("shows the score with the rival first when the match is played away", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: { ...LOADED, match: { ...MATCH, isHome: false } } });

    await renderPage();

    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Betis0–0Benjamín A");
  });

  it("shows the clock derived from the stored instants at the render instant, the score and the players", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: LOADED });

    await renderPage();

    expect(liveMatchFor).toHaveBeenCalledWith({ teamId: "t1", matchId: "m1" });
    expect(screen.getByRole("heading", { level: 1, name: "Benjamín A contra Betis, en directo" })).toBeInTheDocument();
    expect(screen.getByText("12:30")).toBeInTheDocument();
    expect(screen.getByText("Periodo 1 de 2")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A0–0Betis");
    expect(screen.getByRole("button", { name: /^Marta,.*12 minutos/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Lola,.*0 minutos/ })).toBeInTheDocument();
  });

  it("shows the score of the stored goals, now with goal buttons (S3.6 superseded by step 1.9)", async () => {
    const goals = [
      { id: "g1", at: MIN, type: "goal-scored" as const, scorer: "p1", sequence: 3 },
      { id: "g2", at: 2 * MIN, type: "opponent-goal-scored" as const, sequence: 4 },
      { id: "g3", at: 3 * MIN, type: "goal-scored" as const, scorer: "p1", sequence: 5 },
    ];
    liveMatchFor.mockResolvedValue({ ok: true, value: { ...LOADED, log: [lineup, start, ...goals] } });

    await renderPage();

    expect(screen.getByRole("group", { name: "Marcador" })).toHaveTextContent("Benjamín A2–1Betis");
    // The goal buttons wake up once the device has taken the claim of the match (LC10).
    await waitFor(() => expect(screen.getByRole("button", { name: "Gol nuestro" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Gol del rival" })).toBeEnabled();
  });

  it("hands the match details to the minutes report of a finished match (R2.14)", async () => {
    const finished = [
      lineup,
      start,
      { id: "e1", at: 25 * MIN, type: "period-ended" as const, sequence: 3 },
      { id: "s2", at: 30 * MIN, type: "period-started" as const, sequence: 4 },
      { id: "e2", at: 55 * MIN, type: "period-ended" as const, sequence: 5 },
    ];
    const match = { ...MATCH, round: 7, competition: "Liga", kickoffAt: Date.parse("2026-12-20T15:00:00Z") };
    liveMatchFor.mockResolvedValue({ ok: true, value: { ...LOADED, match, log: finished, renderedAt: 56 * MIN } });

    await renderPage();

    expect(await screen.findByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    expect(renderMinutesReportPdf).toHaveBeenCalledWith(
      expect.objectContaining({ details: ["domingo, 20 de diciembre de 2026 · 16:00", "Liga · Jornada 7"], fileName: "benjamin-a-vs-betis-2026-12-20.pdf" }),
    );
  });

  it("redirects to the lineup while there is none", async () => {
    liveMatchFor.mockResolvedValue({ ok: true, value: { ...LOADED, log: [] } });

    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/equipos/t1/partidos/m1/alineacion");
  });

  it("answers 404 for an unknown match, login without a session and a message when unavailable", async () => {
    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "not-found" } });
    await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");

    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "unauthenticated" } });
    await expect(renderPage()).rejects.toThrow("NEXT_REDIRECT:/entrar?sesion=caducada");

    liveMatchFor.mockResolvedValue({ ok: false, error: { kind: "unavailable" } });
    await renderPage();
    expect(screen.getByRole("alert")).toHaveTextContent("No se ha podido completar la operación.");
  });
});
