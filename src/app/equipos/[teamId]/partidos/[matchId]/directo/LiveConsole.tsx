"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";

import { OfflineWarmup } from "@/app/_pwa/OfflineWarmup";
import { SettledMatchesPurge } from "@/app/_pwa/SettledMatchesPurge";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { MatchClock } from "@/app/_components/match-clock/MatchClock";
import { FormationPitch } from "@/app/_components/formation/FormationPitch";
import { FormationSelect } from "@/app/_components/formation/FormationSelect";
import { roleName } from "@/app/_components/formation/pitch-layout";
import { anchorOf, IDLE, pitchSelection, selectionView, type PitchSelectionAction } from "@/app/_components/formation/pitch-selection";
import { SwapBar } from "@/app/_components/formation/SwapBar";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { PlayerRow } from "@/app/_components/player-row/PlayerRow";
import { Scoreboard } from "@/app/_components/scoreboard/Scoreboard";
import { ReportButton } from "@/app/equipos/[teamId]/partidos/[matchId]/_components/ReportButton";
import { ClaimGate } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/ClaimGate";
import { CorrectionList } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/CorrectionList";
import { FormationChangeBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/FormationChangeBar";
import { GoalButtons } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/GoalButtons";
import { LateGoalForm } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LateGoalForm";
import { LateSubstitutionForm } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LateSubstitutionForm";
import { LiveStatus } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LiveStatus";
import { OrphanedEvents } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/OrphanedEvents";
import { PeriodControls } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/PeriodControls";
import { ScorerPicker } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/ScorerPicker";
import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import { SyncChip } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SyncChip";
import { TakeoverDialog } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/TakeoverDialog";
import { EMPTY_LATE_GOAL, lateGoalDraft, lateGoalEvent, scorerPicker } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/goal-draft";
import { EMPTY_LATE_SUBSTITUTION, lateSubstitutionDraft, lateSubstitutionEvent } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/late-substitution-draft";
import { scorerGroups } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/scorer-groups";
import {
  dragAccepted,
  formationChangeEvent,
  freeSlotIds,
  materialiseEvent,
  previewLayout,
  selectionEvent,
  slotOccupants,
  type DragContext,
  type TacticDraft,
} from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/live-tactics";
import { previewEvent } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-preview";
import { useRecordingSession } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-recording-session";
import { useMagnetDrag, type DropTarget, type MagnetPick } from "@/app/_components/magnet/use-magnet-drag";
import { useNow } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-now";
import { useWakeLock } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-wake-lock";
import { warningMessage } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/warning-messages";
import { buildLiveView, type LiveRosterEntry } from "@/application/match/live-view";
import { buildMinutesReport } from "@/application/match/minutes-report";
import { findFormation } from "@/application/team/presentation";
import type { FormationId, LineupSlot, SlotId } from "@/domain/formation";
import type { LocalDate, RecordedEvent } from "@/domain/match";
import type { PlayerId } from "@/domain/player";
import type { MatchFormat } from "@/domain/team";

const NO_SLOTS: ReadonlySet<SlotId> = new Set();

/** What the minutes report prints about the match besides the log and the roster. */
export type ReportMeta = {
  date: LocalDate;
  kickoffAt: number | null;
  round: number | null;
  competition: string | null;
};

type LiveConsoleProps = {
  teamId: string;
  matchId: string;
  ownName: string;
  opponent: string;
  isHome: boolean;
  /** The match's frozen format (D-37). */
  format: MatchFormat;
  roster: readonly LiveRosterEntry[];
  initialLog: readonly RecordedEvent[];
  /** Instant of the server render: the first client render uses it so the markup matches (no hydration mismatch). */
  renderedAt: number;
  reportMeta: ReportMeta;
};

/**
 * The live console (R4.x). The device holds the log (D-49): every tap makes one event (id and instant now), shows it at once
 * and stores it locally without waiting for the network; the view is the pure projection of that log at the current instant, so a reload or a locked screen
 * shows the right clock. Substitutions are two taps (the accessible path) or one drag, then the same confirm bar.
 * Goals are one tap (the rival's) or a tap and a scorer (ours), recorded without a minute: the clock gives it. Forgotten
 * substitutions and goals are entered afterwards with their period and minute, and any goal or substitution can be voided
 * and restored. After the implicit end (D-38) the clock and live substitutions are off here; goals, forgotten actions and
 * corrections stay available (LM3.2), and the minutes report is offered under «Minutos» from then on, made again after every
 * correction. Nothing adds guests or bench players: the call-up is fixed at the lineup.
 */
export function LiveConsole({ teamId, matchId, ownName, opponent, isHome, format, roster, initialLog, renderedAt, reportMeta }: LiveConsoleProps) {
  const { log, pending, failure, durable, record, retry, discard, sync, gate, chip, orphans, canRecord } = useRecordingSession({ teamId, matchId, format, initialLog });
  const latestAt = log.reduce((max, event) => Math.max(max, event.at), 0);

  const initialView = useMemo(() => buildLiveView({ log, format, roster, now: Math.max(renderedAt, latestAt) }), [log, format, roster, renderedAt, latestAt]);
  const running = initialView.ok && initialView.value.clock.state === "running";
  const clockNow = useNow(renderedAt, running);
  const now = Math.max(clockNow, latestAt);
  const result = useMemo(() => buildLiveView({ log, format, roster, now }), [log, format, roster, now]);

  // The report exists only once the match is over; it is built from the log alone, so it does not follow the clock.
  const ended = result.ok && result.value.next === "ended";
  const { date, kickoffAt, round, competition } = reportMeta;
  const report = useMemo(() => {
    if (!ended) return null;
    const built = buildMinutesReport({ log, format, roster, meta: { ownName, rivalName: opponent, date, kickoffAt, round, competition } });
    return built.kind === "ready" ? built.report : null;
  }, [ended, log, format, roster, ownName, opponent, date, kickoffAt, round, competition]);

  const playing = result.ok && (result.value.clock.state === "running" || result.value.clock.state === "paused");
  const wakeLock = useWakeLock(playing);

  const [selection, dispatch] = useReducer(pitchSelection, IDLE);
  const [preview, setPreview] = useState<{ formationId: FormationId; slots: readonly LineupSlot[] } | null>(null);
  const [picker, dispatchPicker] = useReducer(scorerPicker, { open: false });
  const [lateSubstitution, dispatchLateSubstitution] = useReducer(lateSubstitutionDraft, EMPTY_LATE_SUBSTITUTION);
  const [lateGoal, dispatchLateGoal] = useReducer(lateGoalDraft, EMPTY_LATE_GOAL);
  const [openForm, setOpenForm] = useState<"late-substitution" | "late-goal" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pitchHeading = useRef<HTMLHeadingElement>(null);
  const goalsArea = useRef<HTMLDivElement>(null);
  const correctionsHeading = useRef<HTMLHeadingElement>(null);
  const formArea = useRef<HTMLDivElement>(null);
  const formationArea = useRef<HTMLDivElement>(null);

  // A form that opens takes the keyboard focus into its first control, so nobody has to hunt for it below the fold.
  useEffect(() => {
    if (openForm !== null) formArea.current?.querySelector<HTMLElement>("select, button")?.focus();
  }, [openForm]);

  const view = result.ok ? result.value : null;
  // Recording is off while this device does not hold the claim (LC10) or while a save failure waits for the coach (R4.17).
  const blocked = failure !== null || !canRecord;
  const clockState = view?.clock.state ?? null;
  const beforeKickoff = clockState === "not-started";
  const canSwap = view !== null && !blocked && (clockState === "running" || clockState === "paused" || (clockState === "ended" && view.next === "start"));

  // Where everybody stands: the derived layout (step 2.4). A player on the pitch without a slot sends the console back to the plain list.
  const layout = view?.formation ?? null;
  const layoutFormation = layout ? findFormation(layout.formationId, format.playersOnField) : undefined;
  const pitchRows = view?.pitch ?? [];
  const occupants = view && layout && layoutFormation ? slotOccupants(layoutFormation, layout.slots, pitchRows) : null;
  const pitchShown = occupants !== null;
  const freeIds: ReadonlySet<SlotId> = pitchShown && layout && layoutFormation ? freeSlotIds(layoutFormation, layout.slots) : NO_SLOTS;

  // A formation preview only stands while it still covers the players on the pitch and the console may change them.
  const pitchIdSet = new Set(pitchRows.map((row) => row.id));
  const previewFormation = preview ? findFormation(preview.formationId, format.playersOnField) : undefined;
  const activePreview =
    preview !== null &&
    previewFormation !== undefined &&
    pitchShown &&
    canSwap &&
    preview.formationId !== layout?.formationId &&
    preview.slots.length === pitchIdSet.size &&
    preview.slots.every((entry) => pitchIdSet.has(entry.playerId))
      ? { ...preview, formation: previewFormation }
      : null;
  const tacticsOpen = canSwap && activePreview === null;

  const pitchKey = pitchRows.map((row) => row.id).join("|");
  const benchKey = view ? view.bench.map((row) => row.id).join("|") : "";
  const freeKey = [...freeIds].join("|");
  useEffect(() => {
    dispatch({ type: "sync", pitch: new Set(pitchKey.split("|")), bench: new Set(benchKey.split("|")), free: new Set(freeKey === "" ? [] : freeKey.split("|")) });
  }, [pitchKey, benchKey, freeKey]);

  const nameOf = (id: PlayerId) => view?.table.find((row) => row.id === id)?.name ?? "Jugador";
  const say = (text: string) => setAnnouncement(text);
  const focusPitch = () => pitchHeading.current?.focus();
  const focusMagnet = (id: PlayerId) => document.querySelector<HTMLElement>(`[data-player-id="${id}"]`)?.focus();
  const focusFormation = () => formationArea.current?.querySelector<HTMLElement>("select")?.focus();

  /** Records the tactical event; a legacy lineup first writes the pair the pitch was showing (same tap, so it is ordered first). */
  const recordTactic = (draft: TacticDraft) => {
    if (draft.type !== "formation-changed" && layout?.derived) record(materialiseEvent(layout));
    record(draft);
  };

  const finishTactic = (draft: TacticDraft) => {
    recordTactic(draft);
    if (draft.type === "positions-swapped") say(`Intercambio hecho: ${nameOf(draft.firstPlayerId)} ↔ ${nameOf(draft.secondPlayerId)}.`);
    if (draft.type === "player-moved") {
      const role = layoutFormation?.slots.find((slot) => slot.id === draft.slotId)?.role;
      say(role === undefined ? `${nameOf(draft.playerId)} cambia de puesto.` : `${nameOf(draft.playerId)} pasa a ${roleName(role)}.`);
    }
    dispatch({ type: "cancel" });
    focusPitch();
  };

  /** A tap or a drop goes through the reducer: a swap or a move is recorded at once (or after the SwapBar), a substitution waits for its bar. */
  const handle = (action: PitchSelectionAction) => {
    const next = pitchSelection(selection, action);
    if (next.kind === "swap" && !pitchShown) {
      // The plain list has no slots to swap: a second pitch tap just moves the lift.
      if (action.type === "tap" && selection.kind === "one") {
        dispatch({ type: "cancel" });
        dispatch(action);
      }
      return;
    }
    const draft = selectionEvent(next);
    // A swap by taps waits for the SwapBar; a drag swap and any move are recorded at once.
    if (draft !== null && (draft.type === "player-moved" || action.type === "drop")) {
      finishTactic(draft);
      return;
    }
    if (next.kind === "move") return;
    dispatch(action);
  };

  const dragContext: DragContext = { mode: beforeKickoff ? "before-kickoff" : tacticsOpen ? "live" : "closed", pitchSlots: pitchShown, free: freeIds };
  const { containerProps, draggingId } = useMagnetDrag<MagnetPick, DropTarget>({
    onDrop: (from, onto) => {
      if (from.place === "out") return;
      const source = { place: from.place, playerId: from.playerId };
      if (onto.place === "slot") handle({ type: "drop", from: source, onto });
      else if (onto.place === "pitch" || onto.place === "bench") handle({ type: "drop", from: source, onto: { place: onto.place, playerId: onto.playerId } });
    },
    accepts: (from, onto) => dragAccepted(from, onto, dragContext),
  });

  if (!view) return <p role="alert" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">No se ha podido leer el partido. Inténtalo de nuevo.</p>;

  const names = new Map(view.table.map((row) => [row.id, row.name]));
  const { clock } = view;

  // One bar at a time (D-44): the swap bar for two pitch players, the substitution bar for a pitch and a bench player or a lone lift that needs its pair.
  const swapPair = selection.kind === "swap" ? selection : null;
  const loneLift = selection.kind === "one" && (selection.pick.place === "bench" || !pitchShown) ? selection.pick : null;
  const substitutionOut = selection.kind === "substitution" ? selection.out : loneLift?.place === "pitch" ? loneLift.playerId : null;
  const substitutionIn = selection.kind === "substitution" ? selection.in : loneLift?.place === "bench" ? loneLift.playerId : null;
  const selected = selectionView(selection, pitchIdSet);

  const warnings =
    selection.kind === "substitution"
      ? previewEvent({ log, format, roster, now, draft: { type: "substitution", outPlayerId: selection.out, inPlayerId: selection.in } })
      : [];

  const goalsDisabled = blocked || !view.canCorrect;
  const lateSubstitutionBody = openForm === "late-substitution" ? lateSubstitutionEvent(lateSubstitution, format.periods) : null;
  const lateSubstitutionWarnings = lateSubstitutionBody ? previewEvent({ log, format, roster, now, draft: lateSubstitutionBody }) : [];
  const lateGoalBody = openForm === "late-goal" ? lateGoalEvent(lateGoal, format.periods) : null;
  const lateGoalWarnings = lateGoalBody ? previewEvent({ log, format, roster, now, draft: lateGoalBody }) : [];
  const groups = scorerGroups(view, roster);

  const confirmSubstitution = () => {
    if (selection.kind !== "substitution") return;
    record({ type: "substitution", outPlayerId: selection.out, inPlayerId: selection.in });
    say(`Cambio hecho: sale ${names.get(selection.out) ?? "un jugador"}, entra ${names.get(selection.in) ?? "un jugador"}.`);
    dispatch({ type: "cancel" });
    focusPitch();
  };
  const cancelSubstitution = () => {
    dispatch({ type: "cancel" });
    focusPitch();
  };
  const confirmSwap = () => {
    const draft = selectionEvent(selection);
    if (draft !== null) finishTactic(draft);
  };
  /** Escape and the SwapBar's «Cancelar»: forget the lift or the preview and give the focus back to where the coach was. */
  const cancelSelection = () => {
    const anchor = anchorOf(selection);
    dispatch({ type: "cancel" });
    if (anchor !== null) focusMagnet(anchor);
    else if (activePreview !== null) focusFormation();
    setPreview(null);
  };

  const pickFormation = (id: FormationId) => {
    if (!layout || !layoutFormation) return;
    dispatch({ type: "cancel" });
    const next = findFormation(id, format.playersOnField);
    if (id === layout.formationId || !next) {
      setPreview(null);
      return;
    }
    setPreview({ formationId: id, slots: previewLayout(layoutFormation, layout.slots, next) });
  };
  const confirmFormation = () => {
    if (activePreview === null) return;
    record(formationChangeEvent(activePreview.formationId, activePreview.slots));
    say(`Formación cambiada a ${activePreview.formation.name}.`);
    setPreview(null);
    focusPitch();
  };
  const cancelFormation = () => {
    setPreview(null);
    focusFormation();
  };

  const focusGoals = () => goalsArea.current?.querySelector<HTMLElement>("button")?.focus();
  const focusCorrections = () => correctionsHeading.current?.focus();

  const closePicker = () => {
    dispatchPicker({ type: "close" });
    focusGoals();
  };
  const recordOurGoal = (goal: { scorer: string } | { opponentOwnGoal: true }) => {
    record({ type: "goal-scored", ...goal });
    say("scorer" in goal ? `Gol de ${names.get(goal.scorer) ?? "un jugador"}.` : "Gol en propia puerta del rival.");
    closePicker();
  };
  const recordRivalGoal = () => {
    dispatchPicker({ type: "close" });
    record({ type: "opponent-goal-scored" });
    say("Gol del rival.");
  };

  const closeForm = () => {
    setOpenForm(null);
    dispatchLateSubstitution({ type: "reset" });
    dispatchLateGoal({ type: "reset" });
    focusCorrections();
  };
  const toggleForm = (form: "late-substitution" | "late-goal") => {
    if (openForm === form) {
      closeForm();
      return;
    }
    dispatchLateSubstitution({ type: "reset" });
    dispatchLateGoal({ type: "reset" });
    setOpenForm(form);
  };
  const confirmLateSubstitution = () => {
    if (lateSubstitutionBody === null) return;
    record(lateSubstitutionBody);
    say(`Cambio añadido: sale ${names.get(lateSubstitutionBody.outPlayerId) ?? "un jugador"}, entra ${names.get(lateSubstitutionBody.inPlayerId) ?? "un jugador"}.`);
    closeForm();
  };
  const confirmLateGoal = () => {
    if (lateGoalBody === null) return;
    record(lateGoalBody);
    say("Gol añadido.");
    closeForm();
  };
  const voidEvent = (eventId: string) => {
    record({ type: "void", targetId: eventId });
    say("Corrección guardada.");
    focusCorrections();
  };

  /** Taps work from kickoff on and not while a formation preview is open; before kickoff only the drag of a bench player works. */
  const tap = (place: "pitch" | "bench", playerId: string) => {
    if (tacticsOpen) handle({ type: "tap", pick: { place, playerId } });
  };
  const tapSlot = (slotId: SlotId) => {
    if (tacticsOpen) handle({ type: "tap", pick: { place: "slot", slotId } });
  };

  const own = isHome ? { name: ownName, goals: view.score.own } : { name: opponent, goals: view.score.opponent };
  const away = isHome ? { name: opponent, goals: view.score.opponent } : { name: ownName, goals: view.score.own };

  const renderMagnet = (place: "pitch" | "bench", row: (typeof view.pitch)[number]) => (
    <li key={row.id} className={draggingId === row.id ? "opacity-60" : undefined}>
      <Magnet
        place={place}
        playerId={row.id}
        number={row.number}
        name={row.name}
        minutes={row.minutes}
        delta={row.delta}
        owed={row.owed}
        goalkeeper={row.goalkeeper}
        selected={selected.selected.has(row.id)}
        candidate={pitchShown && selected.candidates.has(row.id)}
        onPress={() => tap(place, row.id)}
      />
    </li>
  );

  const pitchIds = new Set(view.pitch.map((row) => row.id));

  return (
    <div
      className="flex flex-col gap-4"
      data-claim={gate.state.kind}
      onKeyDown={(event) => {
        if (event.key === "Escape" && (selection.kind !== "idle" || activePreview !== null)) cancelSelection();
      }}
    >
      <h1 className="sr-only">{`${ownName} contra ${opponent}, en directo`}</h1>
      <OfflineWarmup />
      <SettledMatchesPurge matchId={matchId} />
      <Scoreboard home={own} away={away} />
      <MatchClock
        seconds={clock.elapsedSeconds}
        period={beforeKickoff ? "Sin empezar" : `Periodo ${clock.period} de ${clock.periods}`}
        periodLength={`${Math.round(clock.periodSeconds / 60)}'`}
        running={clock.state === "running"}
        disabled={blocked || !playing}
        onToggle={() => {
          record({ type: clock.state === "running" ? "clock-paused" : "clock-resumed" });
          say(clock.state === "running" ? "Reloj parado." : "Reloj en marcha.");
        }}
      />
      <ClaimGate state={gate.state} online={sync.online} notice={gate.notice} pending={sync.pending} onRetry={gate.retry} onReopen={gate.reopen} onTakeOver={gate.openTakeover} takeoverOpen={gate.takeover !== null} />
      {gate.takeover === null ? null : (
        <TakeoverDialog
          holder={gate.takeover.holder}
          busy={gate.takeover.busy}
          refreshed={gate.takeover.refreshed}
          error={gate.takeover.error}
          onConfirm={() => void gate.confirmTakeover()}
          onCancel={gate.cancelTakeover}
        />
      )}
      <OrphanedEvents orphans={orphans} nameOf={nameOf} />
      <SyncChip chip={chip} teamId={teamId} matchId={matchId} onRetry={sync.retry} onDiscard={() => void sync.discard()} />
      <LiveStatus wakeLock={wakeLock} failure={failure} pending={pending} durable={durable} onRetry={retry} onDiscard={discard} />
      <PeriodControls
        next={view.next}
        period={clock.period}
        periods={clock.periods}
        canUndo={view.undoablePeriodEnd !== null}
        disabled={blocked}
        onStart={() => record({ type: "period-started" })}
        onEnd={() => {
          record({ type: "period-ended" });
          say(`Periodo ${clock.period} terminado.`);
        }}
        onUndo={() => {
          if (view.undoablePeriodEnd === null) return;
          record({ type: "void", targetId: view.undoablePeriodEnd });
          say("Final de periodo deshecho. El reloj sigue parado.");
        }}
      />
      <div ref={goalsArea} className="flex flex-col gap-3">
        <GoalButtons disabled={goalsDisabled} onOurGoal={() => dispatchPicker({ type: "open" })} onRivalGoal={recordRivalGoal} />
        {picker.open && !goalsDisabled ? (
          <ScorerPicker
            {...groups}
            onPick={(playerId) => recordOurGoal({ scorer: playerId })}
            onOwnGoal={() => recordOurGoal({ opponentOwnGoal: true })}
            onCancel={closePicker}
          />
        ) : null}
      </div>
      {beforeKickoff ? <LinkButton href={`/equipos/${teamId}/partidos/${matchId}/alineacion`} tone="outline" label="Cambiar la alineación" /> : null}

      <SubstitutionBar
        outName={substitutionOut === null ? null : (names.get(substitutionOut) ?? "Jugador")}
        inName={substitutionIn === null ? null : (names.get(substitutionIn) ?? "Jugador")}
        warnings={warnings}
        disabled={blocked}
        onConfirm={confirmSubstitution}
        onCancel={cancelSubstitution}
      />

      {swapPair ? (
        <SwapBar
          firstName={names.get(swapPair.first) ?? "Jugador"}
          secondName={names.get(swapPair.second) ?? "Jugador"}
          disabled={blocked}
          onConfirm={confirmSwap}
          onCancel={cancelSelection}
        />
      ) : null}
      {activePreview ? <FormationChangeBar formationName={activePreview.formation.name} disabled={blocked} onConfirm={confirmFormation} onCancel={cancelFormation} /> : null}

      <div {...containerProps} className="flex flex-col gap-4">
        <section aria-labelledby="pitch-heading" className="flex flex-col gap-2">
          <h2 id="pitch-heading" ref={pitchHeading} tabIndex={-1} className="type-label">
            En el campo
          </h2>
          {pitchShown && layout && !beforeKickoff ? (
            <div ref={formationArea}>
              <FormationSelect
                playersOnField={format.playersOnField}
                value={activePreview?.formationId ?? layout.formationId}
                disabled={!canSwap}
                onChange={pickFormation}
              />
            </div>
          ) : null}
          {pitchShown && layout && layoutFormation && occupants ? (
            <FormationPitch
              formation={activePreview?.formation ?? layoutFormation}
              label="Alineación en el campo"
              occupants={activePreview ? (slotOccupants(activePreview.formation, activePreview.slots, pitchRows) ?? occupants) : occupants}
              selected={selected.selected}
              candidates={selected.candidates}
              draggingId={draggingId}
              onPress={(id) => tap("pitch", id)}
              onPressSlot={tacticsOpen && freeIds.size > 0 ? tapSlot : undefined}
            />
          ) : (
            <ul className="pitch flex flex-wrap justify-center gap-x-3 gap-y-6 px-2 pt-6 pb-4">{view.pitch.map((row) => renderMagnet("pitch", row))}</ul>
          )}
        </section>
        <section aria-labelledby="bench-heading" className="flex flex-col gap-2">
          <h2 id="bench-heading" className="type-label">
            Banquillo
          </h2>
          <ul className="flex flex-wrap justify-center gap-x-3 gap-y-6 px-2 pt-4 pb-2">{view.bench.map((row) => renderMagnet("bench", row))}</ul>
        </section>
      </div>

      <section aria-labelledby="minutes-heading" className="flex flex-col gap-2">
        <h2 id="minutes-heading" className="type-label">
          Minutos
        </h2>
        <table className="w-full" aria-label="Minutos de cada jugador">
          <thead>
            <tr className="type-label text-ink-2">
              <th scope="col" className="px-1 text-right font-bold">Dorsal</th>
              <th scope="col" className="px-1 text-left font-bold">Jugador</th>
              <th scope="col" className="px-1 text-right font-bold">Min.</th>
              <th scope="col" className="px-1 text-right font-bold">Reparto</th>
            </tr>
          </thead>
          <tbody>
            {view.table.map((row) => (
              <PlayerRow key={row.id} number={row.number} name={row.name} place={pitchIds.has(row.id) ? "pitch" : "bench"} minutes={row.minutes} delta={row.delta} owed={row.owed} goalkeeper={row.goalkeeper} />
            ))}
          </tbody>
        </table>
        <p className="type-label text-ink-2">Contorno discontinuo y diferencia negativa: al jugador le faltan minutos respecto a su reparto.</p>
        {report === null ? null : <ReportButton report={report} />}
      </section>

      <section aria-labelledby="corrections-heading" className="flex flex-col gap-3">
        <h2 id="corrections-heading" ref={correctionsHeading} tabIndex={-1} className="type-label">
          Correcciones
        </h2>
        <div className="grid grid-cols-1 gap-2">
          <ActionButton
            tone="outline"
            label="Añadir cambio olvidado"
            icon="swap"
            pressed={openForm === "late-substitution"}
            disabled={goalsDisabled}
            onPress={() => toggleForm("late-substitution")}
          />
          <ActionButton
            tone="outline"
            label="Añadir gol olvidado"
            icon="ball"
            pressed={openForm === "late-goal"}
            disabled={goalsDisabled}
            onPress={() => toggleForm("late-goal")}
          />
        </div>
        <div ref={formArea} className="flex flex-col gap-3">
          {openForm === "late-substitution" ? (
            <LateSubstitutionForm
              players={view.table.map((row) => ({ id: row.id, name: row.name }))}
              periods={format.periods}
              state={lateSubstitution}
              warnings={lateSubstitutionWarnings}
              disabled={blocked}
              onChange={dispatchLateSubstitution}
              onConfirm={confirmLateSubstitution}
              onCancel={closeForm}
            />
          ) : null}
          {openForm === "late-goal" ? (
            <LateGoalForm
              groups={groups}
              periods={format.periods}
              state={lateGoal}
              warnings={lateGoalWarnings}
              disabled={blocked}
              onChange={dispatchLateGoal}
              onConfirm={confirmLateGoal}
              onCancel={closeForm}
            />
          ) : null}
        </div>
        <CorrectionList entries={view.corrections} disabled={blocked} onVoid={voidEvent} />
      </section>

      {view.warnings.length > 0 ? (
        <section aria-labelledby="warnings-heading" className="flex flex-col gap-2">
          <h2 id="warnings-heading" className="type-label">
            Avisos
          </h2>
          <ul className="flex flex-col gap-1">
            {view.warnings.map((warning, index) => (
              <li key={`${warning.eventId}-${warning.code}-${index}`} className="type-body border-l-4 border-line-strong pl-3">
                {warningMessage(warning)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="sr-only" aria-live="polite">{announcement}</p>
      <LinkButton href={`/equipos/${teamId}/partidos`} tone="outline" label="Volver a los partidos" />
    </div>
  );
}

