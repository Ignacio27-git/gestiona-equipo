import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { NumberField } from "@/app/_components/number-field/NumberField";
import { TextField } from "@/app/_components/text-field/TextField";
import { archiveMatchAction, saveMatchAction } from "@/app/equipos/[teamId]/partidos/actions";
import { initialKitId } from "@/app/equipos/[teamId]/partidos/_lib/match-form";
import { utcToMadrid } from "@/application/match/madrid-time";
import { FORMAT_BOUNDS, ROUND_BOUNDS } from "@/application/team/presentation";
import type { Match } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

type MatchFormProps = {
  team: {
    id: string;
    /** What a new match starts from; an existing match shows its own frozen snapshot instead. */
    format: MatchFormat;
    kits: readonly { id: string; name: string }[];
    archivedKits: readonly { id: string; name: string }[];
  };
  /** Present when editing; its id travels in the form and the form can archive it. */
  match?: Match;
};

const VENUES = [
  { id: "home", label: "Local" },
  { id: "away", label: "Visitante" },
] as const;

const range = ({ min, max }: { min: number; max: number }) => `Entre ${min} y ${max}.`;

/**
 * Rival, venue, Madrid date and optional time, kit, round, competition and the three format numbers of this
 * match (D-09). The format starts from the team's on create and from the match's own snapshot on edit.
 * Archiving is a separate form so it never submits the fields above.
 */
export function MatchForm({ team, match }: MatchFormProps) {
  const editing = match !== undefined;
  const format = match?.format ?? team.format;
  // The kit a match already has stays selectable even when archived (D-36); others must be active.
  const heldArchivedKit = team.archivedKits.find((kit) => kit.id === match?.kitId);
  const kitOptions = [
    { id: "", label: "Sin equipación" },
    ...team.kits.map(({ id, name }) => ({ id, label: name })),
    ...(heldArchivedKit === undefined ? [] : [{ id: heldArchivedKit.id, label: heldArchivedKit.name }]),
  ];
  return (
    <div className="flex flex-col gap-6">
      <form action={saveMatchAction} className="flex flex-col gap-4">
        <input type="hidden" name="teamId" value={team.id} />
        {editing ? <input type="hidden" name="matchId" value={match.id} /> : null}
        <TextField label="Rival" name="opponent" autoComplete="off" required defaultValue={match?.opponent} />
        <ChoiceField name="venue" legend="Condición" options={VENUES} defaultValue={match?.isHome === false ? "away" : "home"} />
        <TextField label="Fecha" name="date" type="date" required defaultValue={match?.date} />
        <div className="flex flex-col gap-1.5">
          <TextField
            label="Hora"
            name="time"
            type="time"
            defaultValue={match?.kickoffAt == null ? undefined : utcToMadrid(match.kickoffAt).time}
          />
          <p className="type-body text-ink-2">Si todavía no se sabe, déjala vacía y se mostrará «Hora por confirmar».</p>
        </div>
        <ChoiceField name="kitId" legend="Equipación" options={kitOptions} defaultValue={initialKitId(team.kits, match)} />
        <NumberField
          label="Jornada"
          name="round"
          defaultValue={match?.round?.toString()}
          hint={`Opcional. ${range(ROUND_BOUNDS)}`}
        />
        <TextField label="Competición" name="competition" autoComplete="off" defaultValue={match?.competition ?? undefined} />
        <fieldset className="flex flex-col gap-3">
          <legend className="type-label mb-1.5 text-ink-2">Formato de este partido</legend>
          <NumberField
            label="Jugadores en el campo"
            name="playersOnField"
            required
            hint={range(FORMAT_BOUNDS.playersOnField)}
            defaultValue={String(format.playersOnField)}
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Periodos" name="periods" required defaultValue={String(format.periods)} />
            <NumberField label="Minutos por periodo" name="periodMinutes" required defaultValue={String(format.periodMinutes)} />
          </div>
          <p className="type-body text-ink-2">Solo cambia este partido: el formato del equipo no se modifica.</p>
        </fieldset>
        <ActionButton tone="primary" label={editing ? "Guardar partido" : "Añadir partido"} submit />
      </form>
      {editing ? (
        <form action={archiveMatchAction}>
          <input type="hidden" name="teamId" value={team.id} />
          <input type="hidden" name="matchId" value={match.id} />
          <ActionButton tone="outline" label="Archivar partido" submit hug />
        </form>
      ) : null}
    </div>
  );
}
