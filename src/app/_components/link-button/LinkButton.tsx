import Link from "next/link";

type LinkButtonProps = {
  href: string;
  tone: "magnet" | "outline" | "primary";
  label: string;
  /** The link points at the page being shown. */
  current?: boolean;
};

/** A navigation link with the look of ActionButton (64px tall, same tones), so screens never nest a button in a link. */
export function LinkButton({ href, tone, label, current = false }: LinkButtonProps) {
  return (
    <Link
      href={href}
      className="action type-action min-h-16 min-w-16"
      data-tone={tone}
      aria-current={current ? "page" : undefined}
    >
      <span>{label}</span>
    </Link>
  );
}
