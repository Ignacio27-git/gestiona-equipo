import { useId } from "react";

type NumberFieldProps = {
  label: string;
  name: string;
  required?: boolean;
  /** Text, not a number: the server validates the integer, and an empty field stays empty. */
  defaultValue?: string;
  /** Short help under the field, read out with it. */
  hint?: string;
};

/**
 * Labelled whole-number input: 56px tall, 16px text (no zoom on iOS) and the numeric keypad. It is a text
 * input on purpose, so there are no spinners and no locale-dependent parsing in the browser.
 */
export function NumberField({ label, name, required = false, defaultValue, hint }: NumberFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label text-ink-2">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        required={required}
        defaultValue={defaultValue}
        aria-describedby={hint ? hintId : undefined}
        className="type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink"
      />
      {hint ? (
        <p id={hintId} className="type-body text-ink-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
