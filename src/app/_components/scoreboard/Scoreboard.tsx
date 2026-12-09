type Side = { name: string; goals: number };

type ScoreboardProps = {
  home: Side;
  away: Side;
};

export function Scoreboard({ home, away }: ScoreboardProps) {
  return (
    <div role="group" aria-label="Marcador" className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
      <span className="type-team min-w-0 [overflow-wrap:anywhere]">{home.name}</span>
      <span className="type-headline">{`${home.goals}–${away.goals}`}</span>
      <span className="type-team min-w-0 text-right text-ink-2 [overflow-wrap:anywhere]">{away.name}</span>
    </div>
  );
}
