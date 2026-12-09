type DeltaBadgeProps = {
  /** Whole minutes versus the fair share, already computed by the domain. */
  delta: number;
  owed: boolean;
};

/** "+3", "0" or "−4" (U+2212, never a hyphen). */
export function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "0";
}

/** Pill with the signed delta; `owed` adds the marker fill plus a text marker for assistive tech. */
export function DeltaBadge({ delta, owed }: DeltaBadgeProps) {
  const tone = owed ? "bg-marker text-on-marker" : "bg-board text-ink";
  return (
    <span
      className={`inline-flex h-[22px] min-w-[30px] items-center justify-center rounded-pill px-[5px] text-[13px] leading-[22px] font-extrabold shadow-rest ${tone}`}
      data-owed={owed ? "" : undefined}
    >
      <span>{formatDelta(delta)}</span>
      {owed ? <span className="sr-only">necesita minutos</span> : null}
    </span>
  );
}
