import { courtLabel, scoreText, sideNames, type SocialDraw } from "@/lib/social";
import { hhmm } from "@/lib/times";

/**
 * Every game's score (#16, PR 7), round by round, as members read them once the scores are in: no table, since nothing
 * ranks a Social. Each game is its court, then each side by name with the score between them, side 1's games first;
 * one with no score yet says so. Shown once any game has one.
 */
export function SocialScores({
  date,
  draw,
}: {
  /** The week's date: the section's ids are by it, as the board's are. */
  date: string;
  draw: SocialDraw;
}) {
  if (!draw.rounds.some((round) => round.games.some((game) => game.score))) return null;
  const heading = `scores-${date}`;
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <h3 id={heading} className="text-xl font-black">
        Scores
      </h3>
      {draw.rounds.map((round) => {
        const n = Number(round.round);
        return (
          <div key={n} className="flex flex-col gap-1">
            <h4 id={`${heading}-${n}`} className="text-sm font-bold">
              Round {n} · {hhmm(round.startTime)}
            </h4>
            <ul aria-labelledby={`${heading}-${n}`} className="flex flex-col divide-y divide-border rounded-md border border-border">
              {round.games.map((game) => (
                <li key={Number(game.court)} className="flex flex-col gap-0.5 px-3 py-2 text-sm">
                  <span className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
                    {courtLabel(game)}
                    {game.singles && " · singles"}
                  </span>
                  <span className="break-words">
                    {sideNames(game.side1)}{" "}
                    {game.score ? (
                      <strong className="font-mono whitespace-nowrap">{scoreText(game.score)}</strong>
                    ) : (
                      <>
                        <span aria-hidden="true">v</span>
                        <span className="sr-only">against</span>
                      </>
                    )}{" "}
                    {sideNames(game.side2)}
                    {!game.score && <span className="text-fg-muted"> · no score yet</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
