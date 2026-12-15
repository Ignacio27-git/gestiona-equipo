import { useId } from "react";

import { formationsFor } from "@/application/team/presentation";
import type { FormationId } from "@/domain/formation";

type FormationSelectProps = {
  playersOnField: number;
  value: FormationId;
  label?: string;
  disabled?: boolean;
  onChange: (id: FormationId) => void;
};

/** Native select of the formations of one team size (16px, 56px tall for thumbs); the label stays visible. */
export function FormationSelect({ playersOnField, value, label = "Formación", disabled = false, onChange }: FormationSelectProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label text-ink-2">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink"
      >
        {formationsFor(playersOnField).map((formation) => (
          <option key={formation.id} value={formation.id}>
            {formation.name}
          </option>
        ))}
      </select>
    </div>
  );
}
