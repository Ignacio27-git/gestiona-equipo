import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { NumberField } from "@/app/_components/number-field/NumberField";
import { TextField } from "@/app/_components/text-field/TextField";
import { NoKitsPrompt } from "@/app/equipos/[teamId]/_components/NoKitsPrompt";
import { archivePlayerAction, savePlayerAction } from "@/app/equipos/[teamId]/plantilla/actions";
import { POSITION_OPTIONS } from "@/app/equipos/[teamId]/plantilla/_lib/positions";
import type { Player } from "@/domain/player";
import { SHIRT_NUMBER_BOUNDS } from "@/application/team/presentation";

type PlayerFormProps = {
  teamId: string;
  /** Active kits: one number field each. */
  kits: readonly { id: string; name: string }[];
  /** Present when editing; its id travels in the form and the form can archive it. */
  player?: Player;
};

/**
 * Name, optional position and one shirt number per active kit. A repeated number is allowed: the squad
 * warns after saving (D-32). Archiving is a separate form so it never submits the fields above.
 */
export function PlayerForm({ teamId, kits, player }: PlayerFormProps) {
  const editing = player !== undefined;
  return (
    <div className="flex flex-col gap-6">
      <form action={savePlayerAction} className="flex flex-col gap-4">
        <input type="hidden" name="teamId" value={teamId} />
        {editing ? <input type="hidden" name="playerId" value={player.id} /> : null}
        <TextField label="Nombre" name="name" autoComplete="off" required defaultValue={player?.name} />
        <ChoiceField name="position" legend="Posición" options={POSITION_OPTIONS} defaultValue={player?.position ?? ""} />
        {kits.length === 0 ? (
          <NoKitsPrompt teamId={teamId} />
        ) : (
          <div className="flex flex-col gap-3">
            {kits.map((kit) => (
              <NumberField
                key={kit.id}
                label={`Dorsal · ${kit.name}`}
                name={`number-${kit.id}`}
                defaultValue={player?.shirtNumbers[kit.id]?.toString()}
                hint={`Opcional. Entre ${SHIRT_NUMBER_BOUNDS.min} y ${SHIRT_NUMBER_BOUNDS.max}.`}
              />
            ))}
            <p className="type-body text-ink-2">Un dorsal puede repetirse: te avisaremos, pero se guarda igualmente.</p>
          </div>
        )}
        <ActionButton tone="primary" label={editing ? "Guardar jugador" : "Añadir jugador"} submit />
      </form>
      {editing ? (
        <form action={archivePlayerAction}>
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="playerId" value={player.id} />
          <ActionButton tone="outline" label="Archivar jugador" submit hug />
        </form>
      ) : null}
    </div>
  );
}
