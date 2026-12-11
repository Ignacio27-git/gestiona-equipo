import { Icon } from "@/app/_components/icon/Icon";

type MatchClockProps = {
  /** Elapsed seconds, already derived from stored instants by the caller. */
  seconds: number;
  period: string;
  periodLength: string;
  running: boolean;
  /** The toggle is not available (before kickoff, between periods, after the end, or a save is pending). */
  disabled?: boolean;
  onToggle?: () => void;
};

/** "mm:ss"; minutes keep counting past 99. Negative and fractional input is clamped. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const rest = String(total % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

/** Pure view of the clock: it never starts a timer; the paused state is the magnet fill. */
export function MatchClock({ seconds, period, periodLength, running, disabled = false, onToggle }: MatchClockProps) {
  const total = Math.max(0, Math.floor(seconds));
  const tone = running ? "bg-primary text-on-primary" : "bg-magnet text-on-magnet";

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <time className="type-display" dateTime={`PT${Math.floor(total / 60)}M${total % 60}S`} aria-label="Tiempo de juego">
          {formatClock(seconds)}
        </time>
        <span className="text-sm leading-tight font-bold whitespace-nowrap text-ink-2">
          <b className="text-base text-ink">{period}</b>
          {` · de ${periodLength}`}
        </span>
      </div>
      <button
        type="button"
        aria-label={running ? "Pausar el reloj" : "Reanudar el reloj"}
        className={`grid size-16 shrink-0 place-items-center rounded-full shadow-rest ${tone} disabled:opacity-45`}
        disabled={disabled}
        onClick={disabled ? undefined : onToggle}
      >
        <Icon name={running ? "pause" : "play"} size={30} />
      </button>
    </div>
  );
}
