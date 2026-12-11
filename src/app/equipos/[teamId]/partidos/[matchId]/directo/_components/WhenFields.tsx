"use client";

import { useId } from "react";

type WhenFieldsProps = {
  period: number;
  /** Text of the minute field. */
  minute: string;
  /** Periods of the frozen format: the select offers exactly 1..periods. */
  periods: number;
  onPeriod: (period: number) => void;
  onMinute: (text: string) => void;
};

const FIELD = "type-body min-h-14 w-full rounded-md border-2 border-line-strong bg-board px-3 text-ink";

/** Period (limited to the format's) and whole minute of played time where a forgotten action belongs. */
export function WhenFields({ period, minute, periods, onPeriod, onMinute }: WhenFieldsProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-period`} className="type-label text-ink-2">
          Periodo
        </label>
        <select id={`${id}-period`} className={FIELD} value={period} onChange={(event) => onPeriod(Number(event.target.value))}>
          {Array.from({ length: periods }, (_, index) => index + 1).map((value) => (
            <option key={value} value={value}>{`Periodo ${value}`}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-minute`} className="type-label text-ink-2">
          Minuto
        </label>
        <input
          id={`${id}-minute`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={minute}
          aria-describedby={hintId}
          className={FIELD}
          onChange={(event) => onMinute(event.target.value)}
        />
      </div>
      <p id={hintId} className="type-body col-span-2 text-ink-2">
        Minuto de juego dentro del periodo: el 1 es el primer minuto.
      </p>
    </div>
  );
}
