import { useId } from "react";

type SwitchFieldProps = {
  label: string;
  name: string;
  defaultChecked?: boolean;
  /** Short help under the label, read out with the switch. */
  hint?: string;
};

/**
 * An on/off setting: a checkbox with `role="switch"` inside a 56px row. The track and thumb follow the
 * checkbox state through CSS only, so it works without JavaScript and the state is never colour alone
 * (the thumb moves and the track fills).
 */
export function SwitchField({ label, name, defaultChecked = false, hint }: SwitchFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className="type-body flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-md border-2 border-line-strong bg-board px-3 has-checked:border-ink has-checked:bg-board-2"
      >
        <span>{label}</span>
        <input
          id={id}
          name={name}
          type="checkbox"
          role="switch"
          defaultChecked={defaultChecked}
          aria-describedby={hint ? hintId : undefined}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-8 w-14 shrink-0 rounded-full border-2 border-line-strong bg-board-2 transition-colors peer-checked:border-ink peer-checked:bg-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-focus after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-6 peer-checked:after:bg-on-primary"
        />
      </label>
      {hint ? (
        <p id={hintId} className="type-body px-1 text-ink-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
