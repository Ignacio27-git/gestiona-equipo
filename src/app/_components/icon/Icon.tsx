export type IconName = "ball" | "swap" | "exchange" | "pause" | "play" | "x";

type IconProps = {
  name: IconName;
  size?: 24 | 30;
};

const SHAPES: Record<IconName, React.ReactNode> = {
  ball: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5l4.3 3.1-1.6 5h-5.4l-1.6-5z" />
      <path d="M12 3v4.5M20.6 9.5l-4.3 1.1M17 19.5l-2.3-3.9M7 19.5l2.3-3.9M3.4 9.5l4.3 1.1" />
    </>
  ),
  swap: <path d="M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4" />,
  exchange: <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
};

/** Inline decorative icon: the control that holds it carries the accessible name. */
export function Icon({ name, size = 24 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      {SHAPES[name]}
    </svg>
  );
}
