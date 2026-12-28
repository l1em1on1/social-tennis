import type { ReactNode } from "react";
import { SocialDrawRound } from "@/components/social-draw-round";
import type { SocialDraw } from "@/lib/social";

export function SocialScores({
  date,
  draw,
}: {
  /** The section's ids are by it, as the board's are. */
  date: string;
  draw: SocialDraw;
}): ReactNode {
  if (!draw.rounds.some((round) => round.games.length > 0)) return null;
  const hasScores = draw.rounds.some((round) => round.games.some((game) => game.score));
  const heading = `scores-${date}`;
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <h3 id={heading} className="text-xl font-black">
        {hasScores ? "Scores" : "Full draw"}
      </h3>
      {draw.rounds.map((round) => (
        <SocialDrawRound key={round.round} date={date} round={round} />
      ))}
    </section>
  );
}
