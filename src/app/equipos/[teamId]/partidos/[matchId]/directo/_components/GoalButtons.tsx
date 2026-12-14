import { ActionButton } from "@/app/_components/action-button/ActionButton";

type GoalButtonsProps = {
  /** A failed save is waiting for the coach, or the match cannot take goals yet: nothing is recorded meanwhile. */
  disabled: boolean;
  /** «Gol nuestro» only asks who scored: the goal is recorded by the picker. */
  onOurGoal: () => void;
  /** «Gol del rival» records at once (one tap). */
  onRivalGoal: () => void;
};

/** The two live goal buttons, 64px thumb targets. They stay available after the end: goals may still be entered. */
export function GoalButtons({ disabled, onOurGoal, onRivalGoal }: GoalButtonsProps) {
  return (
    <div role="group" aria-label="Goles" className="grid grid-cols-2 gap-2">
      <ActionButton tone="primary" label="Gol nuestro" icon="ball" disabled={disabled} onPress={onOurGoal} />
      <ActionButton tone="outline" label="Gol del rival" icon="ball" disabled={disabled} onPress={onRivalGoal} />
    </div>
  );
}
