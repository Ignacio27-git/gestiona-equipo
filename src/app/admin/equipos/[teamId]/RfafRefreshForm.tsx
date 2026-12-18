"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { REFRESH_STALE_MESSAGE, warningLabel } from "@/app/admin/_messages";
import { ImportSummaryView } from "@/app/admin/equipos/[teamId]/ImportSummaryView";
import { refreshRfafTeamAction, type RfafRefreshState } from "@/app/admin/equipos/[teamId]/actions";
import type { MatchLabel, RefreshPlan, RefreshWarning } from "@/application/importer/refresh-plan";

const IDLE: RfafRefreshState = { kind: "idle" };

/** ISO date to the Spanish day/month/year; the value is already the Madrid calendar day (no clock involved). */
const day = (iso: string): string => iso.split("-").reverse().join("/");

function matchText(match: MatchLabel): string {
  const parts = [match.round === null ? null : `Jornada ${match.round}`, day(match.date), `${match.opponent} (${match.isHome ? "local" : "visitante"})`];
  return parts.filter((part) => part !== null).join(" · ");
}

/** «1 jugador», «11 jugadores»: the count in a group heading. */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** «Se añadirán: 11 jugadores, 24 partidos»; a kind with no rows is left out. */
function kindsTitle(title: string, players: number, matches: number): string {
  const parts = [players > 0 ? count(players, "jugador", "jugadores") : null, matches > 0 ? count(matches, "partido", "partidos") : null];
  return `${title}: ${parts.filter((part) => part !== null).join(", ")}`;
}

function Group({ title, empty, children }: { title: string; empty?: boolean; children: ReactNode }) {
  if (empty) return null;
  return (
    <section role="group" aria-label={title} className="flex flex-col gap-2">
      <h3 className="type-title">{title}</h3>
      {children}
    </section>
  );
}

/** Players or matches inside a group, under a small label so long lists stay readable. */
function SubGroup({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  if (empty) return null;
  return (
    <section role="group" aria-label={title} className="flex flex-col gap-1">
      <h4 className="type-label text-ink-2">{title}</h4>
      <ul className="flex flex-col gap-1">{children}</ul>
    </section>
  );
}

const ITEM = "type-body flex flex-col border-l-4 border-line-strong bg-board-2 px-3 py-2";

/** A player's name keeps the uppercase name style; a match line reads as plain text (it is longer). */
const PlayerName = ({ name }: { name: string }) => <span className="type-team">{name}</span>;
const MatchLine = ({ match }: { match: MatchLabel }) => <span>{matchText(match)}</span>;

function warningItem(warning: RefreshWarning, index: number) {
  const subject =
    warning.kind === "player-missing" ? (
      <PlayerName name={warning.player.name} />
    ) : warning.kind === "match-missing" || warning.kind === "match-date-changed" ? (
      <MatchLine match={warning.match} />
    ) : warning.item.entity === "player" ? (
      <PlayerName name={warning.item.name} />
    ) : (
      <MatchLine match={warning.item} />
    );
  return (
    <li key={index} className={ITEM}>
      {subject}
      <span className="text-ink-2">{warningLabel(warning.kind)}</span>
      {warning.kind === "match-date-changed" ? <span className="text-ink-2">Fecha en la RFAF: {day(warning.upstreamDate)}</span> : null}
      {(warning.kind === "match-missing" || warning.kind === "match-date-changed") && warning.hasEvents ? (
        <span className="text-ink-2">Partido jugado (con eventos registrados): no se toca.</span>
      ) : null}
    </li>
  );
}

function PlanView({ plan, ref }: { plan: RefreshPlan; ref: Ref<HTMLElement> }) {
  const { additions, links, warnings } = plan;
  const added = { players: additions.players.length, matches: additions.matches.length };
  const linked = { players: links.players.length, matches: links.matches.length };
  const hasChanges = added.players + added.matches + linked.players + linked.matches > 0;
  return (
    <section ref={ref} tabIndex={-1} aria-label="Cambios propuestos" className="flex flex-col gap-4">
      {hasChanges ? null : <p className="type-body">No hay cambios que aplicar.</p>}
      <Group title={kindsTitle("Se añadirán", added.players, added.matches)} empty={added.players + added.matches === 0}>
        <SubGroup title="Jugadores" empty={added.players === 0}>
          {additions.players.map((player, index) => (
            <li key={`p${index}`} className={ITEM}>
              <PlayerName name={player.name} />
            </li>
          ))}
        </SubGroup>
        <SubGroup title="Partidos" empty={added.matches === 0}>
          {additions.matches.map((match, index) => (
            <li key={`m${index}`} className={ITEM}>
              <MatchLine match={match} />
            </li>
          ))}
        </SubGroup>
      </Group>
      <Group title={kindsTitle("Se vincularán", linked.players, linked.matches)} empty={linked.players + linked.matches === 0}>
        <SubGroup title="Jugadores" empty={linked.players === 0}>
          {links.players.map((player, index) => (
            <li key={`p${index}`} className={ITEM}>
              <PlayerName name={player.name} />
              <span className="text-ink-2">Ya existe en tu plantilla: solo se enlaza con la RFAF.</span>
            </li>
          ))}
        </SubGroup>
        <SubGroup title="Partidos" empty={linked.matches === 0}>
          {links.matches.map((match, index) => (
            <li key={`m${index}`} className={ITEM}>
              <MatchLine match={match} />
              <span className="text-ink-2">
                Ya existe en tu calendario: solo se enlaza con la RFAF{match.hasEvents ? " (con eventos registrados, no se toca nada más)" : ""}.
              </span>
            </li>
          ))}
        </SubGroup>
      </Group>
      <Group title={`Avisos: ${warnings.length}`} empty={warnings.length === 0}>
        <ul className="flex flex-col gap-1">{warnings.map(warningItem)}</ul>
      </Group>
      {plan.fixturesWithoutDate > 0 ? (
        <p className="type-body text-ink-2">{plan.fixturesWithoutDate} partido(s) de la RFAF sin fecha no se importan.</p>
      ) : null}
    </section>
  );
}

/**
 * Refresh of a team that already stores its RFAF links (RR-2). The first step fetches and shows what would
 * change without writing; the second applies it. The only fields sent back are the team id, the step and the
 * opaque fingerprint: names and the plan never travel from the browser (RR-3, RR-8).
 */
export function RfafRefreshForm({ teamId }: { teamId: string }) {
  const [state, action, pending] = useActionState(refreshRfafTeamAction, IDLE);
  // Cancelling, «Volver» and «Volver a actualizar» return to the idle view; the next submission returns a new
  // state object, which shows again.
  const [dismissed, setDismissed] = useState<RfafRefreshState | null>(null);
  // Whatever a request produced (proposed changes, result or error) takes focus, so keyboard and screen-reader
  // users are not dropped on <body> when the button they pressed is disabled and then removed.
  const outcome = useRef<HTMLElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.kind !== "idle") outcome.current?.focus();
  }, [state]);
  useEffect(() => {
    if (dismissed !== null) form.current?.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  }, [dismissed]);

  if (state.kind === "done" && state !== dismissed) {
    return (
      <ImportSummaryView ref={outcome} summary={state.summary} title="Resultado de la actualización" notice="Actualización completada.">
        <ActionButton tone="outline" label="Volver a actualizar" onPress={() => setDismissed(state)} />
      </ImportSummaryView>
    );
  }

  const preview = state.kind === "preview" && state !== dismissed ? state : null;
  const canConfirm = preview !== null && preview.plan.additions.players.length + preview.plan.additions.matches.length + preview.plan.links.players.length + preview.plan.links.matches.length > 0;
  return (
    <form ref={form} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="step" value={preview ? "confirm" : "preview"} />
      {preview ? <input type="hidden" name="fingerprint" value={preview.fingerprint} /> : null}
      {pending ? <FormMessage notice="Consultando la RFAF…" /> : null}
      {state.kind === "error" && !pending && state !== dismissed ? (
        <div
          ref={(node) => {
            outcome.current = node;
          }}
          tabIndex={-1}
        >
          <FormMessage error={state.message} />
        </div>
      ) : null}
      {preview && !pending && preview.stale ? <FormMessage notice={REFRESH_STALE_MESSAGE} /> : null}
      {preview ? <PlanView plan={preview.plan} ref={outcome} /> : null}
      {preview ? (
        <>
          {canConfirm ? <ActionButton tone="primary" label="Confirmar actualización" submit disabled={pending} /> : null}
          <ActionButton tone="outline" label={canConfirm ? "Cancelar" : "Volver"} disabled={pending} onPress={() => setDismissed(state)} />
        </>
      ) : (
        <ActionButton tone="primary" label="Actualizar desde la RFAF" submit disabled={pending} />
      )}
    </form>
  );
}
