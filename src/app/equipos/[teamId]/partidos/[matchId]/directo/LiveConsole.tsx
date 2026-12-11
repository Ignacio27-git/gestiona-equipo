"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";

import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { MatchClock } from "@/app/_components/match-clock/MatchClock";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { PlayerRow } from "@/app/_components/player-row/PlayerRow";
import { Scoreboard } from "@/app/_components/scoreboard/Scoreboard";
import { LiveStatus } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/LiveStatus";
import { PeriodControls } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/PeriodControls";
import { SubstitutionBar } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_components/SubstitutionBar";
import { EMPTY_DRAFT, substitutionDraft } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-draft";
import { previewSubstitution } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-preview";
import { useLiveLog } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-live-log";
import { useMagnetDrag } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-magnet-drag";
import { useNow } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-now";
import { useWakeLock } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/use-wake-lock";
import { warningMessage } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/warning-messages";
import { recordLiveEventAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import { buildLiveView, type LiveRosterEntry } from "@/application/match/live-view";
import type { RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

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
};

/**
 * The live console (R4.x). The browser holds the log: every tap makes one event (id and instant now), shows it at once
 * and sends it; the view is the pure projection of that log at the current instant, so a reload or a locked screen
 * shows the right clock. Substitutions are two taps (the accessible path) or one drag, then the same confirm bar.
 * Nothing here adds guests, bench players or goals: the call-up is fixed at the lineup and goals come in step 1.9.
 */
export function LiveConsole({ teamId, matchId, ownName, opponent, isHome, format, roster, initialLog, renderedAt }: LiveConsoleProps) {
  const { log, pending, failure, record, retry, discard } = useLiveLog({ teamId, matchId, initialLog, send: recordLiveEventAction });
  const latestAt = log.reduce((max, event) => Math.max(max, event.at), 0);

  const initialView = useMemo(() => buildLiveView({ log, format, roster, now: Math.max(renderedAt, latestAt) }), [log, format, roster, renderedAt, latestAt]);
  const running = initialView.ok && initialView.value.clock.state === "running";
  const clockNow = useNow(renderedAt, running);
  const now = Math.max(clockNow, latestAt);
  const result = useMemo(() => buildLiveView({ log, format, roster, now }), [log, format, roster, now]);

  const playing = result.ok && (result.value.clock.state === "running" || result.value.clock.state === "paused");
  const wakeLock = useWakeLock(playing);

  const [draft, dispatch] = useReducer(substitutionDraft, EMPTY_DRAFT);
  const [announcement, setAnnouncement] = useState("");
  const pitchHeading = useRef<HTMLHeadingElement>(null);

  const view = result.ok ? result.value : null;
  const pitchKey = view ? view.pitch.map((row) => row.id).join("|") : "";
  const benchKey = view ? view.bench.map((row) => row.id).join("|") : "";
  useEffect(() => {
    dispatch({ type: "sync", pitch: new Set(pitchKey.split("|")), bench: new Set(benchKey.split("|")) });
  }, [pitchKey, benchKey]);

  const { containerProps, draggingId } = useMagnetDrag({
    onDrop: (from, onto) => dispatch({ type: "drop", from, onto }),
  });

  if (!view) return <p role="alert" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">No se ha podido leer el partido. Inténtalo de nuevo.</p>;

  const names = new Map(view.table.map((row) => [row.id, row.name]));
  const blocked = failure !== null;
  const { clock } = view;
  const canSwap = !blocked && (clock.state === "running" || clock.state === "paused" || (clock.state === "ended" && view.next === "start"));
  const beforeKickoff = clock.state === "not-started";

  const warnings =
    draft.out !== null && draft.in !== null
      ? previewSubstitution({ log, format, roster, now, outPlayerId: draft.out, inPlayerId: draft.in })
      : [];

  const say = (text: string) => setAnnouncement(text);
  const focusPitch = () => pitchHeading.current?.focus();

  const confirmSubstitution = () => {
    if (draft.out === null || draft.in === null) return;
    record({ type: "substitution", outPlayerId: draft.out, inPlayerId: draft.in });
    say(`Cambio hecho: sale ${names.get(draft.out) ?? "un jugador"}, entra ${names.get(draft.in) ?? "un jugador"}.`);
    dispatch({ type: "cancel" });
    focusPitch();
  };
  const cancelSubstitution = () => {
    dispatch({ type: "cancel" });
    focusPitch();
  };

  const tap = (place: "pitch" | "bench", playerId: string) => {
    if (canSwap) dispatch({ type: "tap", place, playerId });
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
        selected={draft.out === row.id || draft.in === row.id}
        onPress={() => tap(place, row.id)}
      />
    </li>
  );

  const pitchIds = new Set(view.pitch.map((row) => row.id));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">{`${ownName} contra ${opponent}, en directo`}</h1>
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
      <LiveStatus wakeLock={wakeLock} failure={failure} pending={pending} onRetry={retry} onDiscard={discard} />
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
      {beforeKickoff ? <LinkButton href={`/equipos/${teamId}/partidos/${matchId}/alineacion`} tone="outline" label="Cambiar la alineación" /> : null}

      <SubstitutionBar
        outName={draft.out === null ? null : (names.get(draft.out) ?? "Jugador")}
        inName={draft.in === null ? null : (names.get(draft.in) ?? "Jugador")}
        warnings={warnings}
        disabled={blocked}
        onConfirm={confirmSubstitution}
        onCancel={cancelSubstitution}
      />

      <div {...containerProps} className="flex flex-col gap-4">
        <section aria-labelledby="pitch-heading" className="flex flex-col gap-2">
          <h2 id="pitch-heading" ref={pitchHeading} tabIndex={-1} className="type-label">
            En el campo
          </h2>
          <ul className="pitch flex flex-wrap justify-center gap-x-3 gap-y-6 px-2 pt-6 pb-4">{view.pitch.map((row) => renderMagnet("pitch", row))}</ul>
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
      </section>

      {view.warnings.length > 0 ? (
        <section aria-labelledby="warnings-heading" className="flex flex-col gap-2">
          <h2 id="warnings-heading" className="type-label">
            Avisos
          </h2>
          <ul className="flex flex-col gap-1">
            {view.warnings.map((warning, index) => (
              <li key={`${warning.eventId}-${warning.code}-${index}`} className="type-body border-l-4 border-marker pl-3">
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

