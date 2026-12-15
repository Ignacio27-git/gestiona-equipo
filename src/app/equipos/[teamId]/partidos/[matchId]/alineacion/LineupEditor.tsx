"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { recordLiveEventAction } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/actions";
import type { MatchEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

type Role = "starter" | "bench" | "out";

export interface LineupCandidate {
  readonly id: string;
  readonly name: string;
  readonly number: number | null;
  /** A guest of this match (not a player of the team). */
  readonly guest: boolean;
}

type LineupEditorProps = {
  teamId: string;
  matchId: string;
  /** The match's frozen format (D-37): it says how many starters it expects. */
  format: MatchFormat;
  candidates: readonly LineupCandidate[];
  /** The lineup already stored, if any: the editor starts from it. */
  initial: { readonly starters: readonly string[]; readonly bench: readonly string[] } | null;
};

const OPTIONS: readonly { role: Role; label: string }[] = [
  { role: "starter", label: "Titular" },
  { role: "bench", label: "Banquillo" },
  { role: "out", label: "No viene" },
];

const describe = (candidate: LineupCandidate): string =>
  [candidate.name, candidate.number === null ? "sin dorsal" : `dorsal ${candidate.number}`, ...(candidate.guest ? ["invitado"] : [])].join(", ");

/**
 * Sets the call-up before kickoff: each person is a starter, on the bench or not coming. Saving records one
 * `lineup-set` event (the console action refuses it once a period has started) and opens the live console. A starter
 * count different from the format is only a notice (D-10). A retry after a failure resends the same event.
 */
export function LineupEditor({ teamId, matchId, format, candidates, initial }: LineupEditorProps) {
  const router = useRouter();
  const [roles, setRoles] = useState<Readonly<Record<string, Role>>>(() => {
    const start: Record<string, Role> = {};
    for (const id of initial?.starters ?? []) start[id] = "starter";
    for (const id of initial?.bench ?? []) start[id] = start[id] ?? "bench";
    return start;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ key: string; event: MatchEvent } | null>(null);

  const roleOf = (id: string): Role => roles[id] ?? "out";
  const starters = candidates.filter((candidate) => roleOf(candidate.id) === "starter").map((candidate) => candidate.id);
  const bench = candidates.filter((candidate) => roleOf(candidate.id) === "bench").map((candidate) => candidate.id);

  const save = async () => {
    const key = JSON.stringify([starters, bench]);
    if (attempt.current?.key !== key) {
      attempt.current = { key, event: { id: crypto.randomUUID(), at: Date.now(), type: "lineup-set", starters, bench } };
    }
    setSaving(true);
    setError(null);
    let result;
    try {
      result = await recordLiveEventAction({ teamId, matchId, event: attempt.current.event });
    } catch {
      result = null;
    }
    if (result?.ok) {
      router.push(`/equipos/${teamId}/partidos/${matchId}/directo`);
      return;
    }
    setSaving(false);
    setError(result?.message ?? "No se ha podido completar la operación. Inténtalo de nuevo.");
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {candidates.map((candidate) => (
          <li key={candidate.id}>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="type-body mb-1 font-bold">{describe(candidate)}</legend>
              <div className="grid grid-cols-3 gap-2">
                {OPTIONS.map((option) => (
                  <label
                    key={option.role}
                    className="type-body flex min-h-11 cursor-pointer items-center justify-center rounded-md border-2 border-line-strong bg-board px-2 text-center has-checked:border-ink has-checked:bg-board-2 has-checked:font-bold has-focus-visible:outline-[3px] has-focus-visible:outline-offset-2 has-focus-visible:outline-solid has-focus-visible:outline-(--focus)"
                  >
                    <input
                      type="radio"
                      name={`role-${candidate.id}`}
                      value={option.role}
                      checked={roleOf(candidate.id) === option.role}
                      onChange={() => setRoles((current) => ({ ...current, [candidate.id]: option.role }))}
                      className="sr-only"
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>

      <p className="type-body font-bold">{`Titulares: ${starters.length} de ${format.playersOnField} · Convocados: ${starters.length + bench.length}`}</p>
      {starters.length === 0 ? (
        <p className="type-body">Elige al menos un titular.</p>
      ) : starters.length !== format.playersOnField ? (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          {`El formato pide ${format.playersOnField} titulares. Puedes guardar igualmente.`}
        </p>
      ) : null}
      <FormMessage error={error} />
      <ActionButton tone="primary" label="Guardar alineación" disabled={saving || starters.length === 0} onPress={() => void save()} />
    </div>
  );
}
