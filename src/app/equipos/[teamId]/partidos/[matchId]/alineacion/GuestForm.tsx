import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { NumberField } from "@/app/_components/number-field/NumberField";
import { TextField } from "@/app/_components/text-field/TextField";
import { addGuestAction } from "@/app/equipos/[teamId]/partidos/[matchId]/alineacion/actions";

type GuestFormProps = {
  teamId: string;
  matchId: string;
};

/**
 * Adds a guest to this match, before kickoff only (the action refuses it afterwards, R2.4). A guest is just a name
 * and an optional shirt number: nothing else about a minor is stored (rule 11). It lives on the lineup screen, never
 * in the live console.
 */
export function GuestForm({ teamId, matchId }: GuestFormProps) {
  return (
    <form action={addGuestAction} className="flex flex-col gap-3">
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="matchId" value={matchId} />
      <TextField label="Nombre del invitado" name="name" required />
      <NumberField label="Dorsal (opcional)" name="shirtNumber" />
      <p className="type-body text-ink-2">Después de empezar el partido no se pueden cambiar ni los invitados ni la convocatoria.</p>
      <ActionButton tone="outline" label="Añadir invitado" submit />
    </form>
  );
}
