import { saveFormatAction } from "@/app/equipos/[teamId]/actions";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { LimitField } from "@/app/_components/limit-field/LimitField";
import { NumberField } from "@/app/_components/number-field/NumberField";
import { SwitchField } from "@/app/_components/switch-field/SwitchField";
import { TextField } from "@/app/_components/text-field/TextField";
import type { TeamDetails } from "@/application/team/ports";
import { playersOnFieldOptions } from "@/application/access/format-options";

export const FORMAT_NOTE = "Los partidos ya creados conservan el formato con el que se crearon.";

type FormatFormProps = { team: Pick<TeamDetails, "id" | "name" | "format"> };

/** Name, numbers and substitution rules of one team (club admin only; the page and the action enforce it). */
export function FormatForm({ team }: FormatFormProps) {
  const { format } = team;
  const limit = format.substitutions.maxSubstitutions;
  return (
    <form action={saveFormatAction} className="flex flex-col gap-4">
      <input type="hidden" name="teamId" value={team.id} />
      <TextField label="Nombre del equipo" name="name" autoComplete="off" required defaultValue={team.name} />
      <ChoiceField
        legend="Jugadores en el campo"
        name="playersOnField"
        options={playersOnFieldOptions().map(({ value, label }) => ({ id: String(value), label }))}
        defaultValue={String(format.playersOnField)}
      />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Periodos" name="periods" required defaultValue={String(format.periods)} />
        <NumberField label="Minutos por periodo" name="periodMinutes" required defaultValue={String(format.periodMinutes)} />
      </div>
      <SwitchField
        label="Se puede volver a entrar"
        name="reentry"
        defaultChecked={format.substitutions.reentry}
        hint="Quien sale del campo puede volver a jugar."
      />
      <LimitField
        legend="Límite de cambios"
        name="limit"
        maxName="limitMax"
        defaultKind={limit.kind}
        defaultMax={limit.kind === "limited" ? String(limit.max) : undefined}
      />
      <p className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">{FORMAT_NOTE}</p>
      <ActionButton tone="primary" label="Guardar" submit />
    </form>
  );
}
