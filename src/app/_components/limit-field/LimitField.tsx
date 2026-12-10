import { useId } from "react";

export type LimitKind = "unlimited" | "limited" | "unset";

const KINDS: readonly { kind: LimitKind; label: string }[] = [
  { kind: "unlimited", label: "Sin límite" },
  { kind: "limited", label: "Limitado" },
  { kind: "unset", label: "Sin decidir" },
];

type LimitFieldProps = {
  legend: string;
  /** Name of the radio group: `unlimited`, `limited` or `unset`. */
  name: string;
  /** Name of the maximum; the server ignores it unless the kind is `limited`. */
  maxName: string;
  defaultKind: LimitKind;
  defaultMax?: string;
};

/**
 * The three states of the substitution limit (D-10). The maximum is in the page from the start and only
 * revealed while "Limitado" is checked (`:has()`, no JavaScript); the server reads it only for that kind.
 */
export function LimitField({ legend, name, maxName, defaultKind, defaultMax }: LimitFieldProps) {
  const maxId = useId();
  return (
    <fieldset className="group flex flex-col gap-2">
      <legend className="type-label mb-1.5 text-ink-2">{legend}</legend>
      {KINDS.map(({ kind, label }) => (
        <label
          key={kind}
          className="type-body flex min-h-14 cursor-pointer items-center gap-3 rounded-md border-2 border-line-strong bg-board px-3 has-checked:border-ink has-checked:bg-board-2"
        >
          <input type="radio" name={name} value={kind} defaultChecked={kind === defaultKind} className="size-5 accent-primary" />
          <span>{label}</span>
        </label>
      ))}
      <div className="hidden flex-col gap-1.5 group-has-[input[value=limited]:checked]:flex">
        <label htmlFor={maxId} className="type-label text-ink-2">
          Máximo de cambios
        </label>
        <input
          id={maxId}
          name={maxName}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          defaultValue={defaultMax}
          className="type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink"
        />
      </div>
    </fieldset>
  );
}
