import { Icon, type IconName } from "@/app/_components/icon/Icon";

type ActionButtonProps = {
  tone: "magnet" | "outline" | "primary";
  label: string;
  /** Accessible name when the visible label alone is ambiguous (several "Recuperar" in a list); starts with `label`. */
  ariaLabel?: string;
  icon?: IconName;
  /** Renders `aria-pressed` only when defined (toggle buttons). */
  pressed?: boolean;
  disabled?: boolean;
  /** Submits the surrounding form instead of acting as a plain button. */
  submit?: boolean;
  /** The button is only as wide as its label (e.g. Recuperar at the end of a row): 12px side padding keeps the label off the outline. */
  hug?: boolean;
  /** Extra state hook, e.g. `data-armed` from SubstituteButton. */
  data?: Record<`data-${string}`, string | undefined>;
  onPress?: () => void;
};

/** Thumb-bar action: 64px tall, 12px radius, tone and pressed look come from globals.css `.action`. */
export function ActionButton({ tone, label, ariaLabel, icon, pressed, disabled = false, submit = false, hug = false, data, onPress }: ActionButtonProps) {
  return (
    <button
      type={submit ? "submit" : "button"}
      className={hug ? "action type-action min-h-16 min-w-16 px-3" : "action type-action min-h-16 min-w-16"}
      data-tone={tone}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      aria-disabled={disabled ? true : undefined}
      disabled={disabled}
      // No inline closure: a handler created here could not be serialised when a Server Component renders the button.
      onClick={disabled ? undefined : onPress}
      {...data}
    >
      {icon ? <Icon name={icon} /> : null}
      <span>{label}</span>
    </button>
  );
}
