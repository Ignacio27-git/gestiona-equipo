import { ActionButton } from "@/app/_components/action-button/ActionButton";

type SubstituteButtonProps = {
  armed: boolean;
  onPress?: () => void;
};

/** The label stays «Cambio»; the armed state is conveyed by aria-pressed and the pressed look. */
export function SubstituteButton({ armed, onPress }: SubstituteButtonProps) {
  return (
    <ActionButton
      tone="primary"
      label="Cambio"
      icon="swap"
      pressed={armed}
      data={{ "data-armed": armed ? "" : undefined }}
      onPress={onPress}
    />
  );
}
