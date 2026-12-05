import { cx } from "@/lib/cx";
import { courtLabel, type DrawPlace, type SocialDraw } from "@/lib/social";
import { hhmm } from "@/lib/times";

/**
 * A side's names, a partner to a line (the owner's review of #349: a name broken across two lines read as unfinished),
 * heard as one: "Alex Morgan and Sam Morgan". A place nobody holds is "Empty place".
 */
export function SideNames({ side }: { side: readonly DrawPlace[] }) {
  return side.map((place, index) => (
    // A name that wraps hangs its later lines, so where one partner ends and the next begins still shows.
    <span key={index} className="block pl-3 -indent-3">
      {/* Spaced both sides, so its text reads as heard too: "Alex Morgan and Sam Morgan". */}
      {index > 0 && <span className="sr-only">{" and "}</span>}
      {place.empty || !place.name ? "Empty place" : place.name}
    </span>
  ));
}

/** Which side won a game, by its games: 1 or 2, or 0 for a level one, or one with no score. */
const winnerOf = (score: { side1: number | string; side2: number | string } | null) =>
  !score ? 0 : Number(score.side1) > Number(score.side2) ? 1 : Number(score.side2) > Number(score.side1) ? 2 : 0;

/**
 * Every game's score (#16, PR 7), round by round, once any game has one: each game a scoreboard, as a League's Game is
 * (`ScoreTable`; the owner's review of #349), its court above it. A row a side, its partners one above the other, and
 * its games large on the right; the winner's side bold, with a tick heard as "won", and the other muted, so colour is
 * never the only sign. A game with no score yet has a dash for each side, heard as "no score yet". Each is a table
 * named by its round and court, so a screen reader can find one among many.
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
            <ul aria-labelledby={`${heading}-${n}`} className="flex flex-col gap-2">
              {round.games.map((game) => {
                const winner = winnerOf(game.score);
                return (
                  <li key={Number(game.court)} className="rounded-md border border-border px-3 pt-1.5">
                    <table className="w-full border-collapse text-left">
                      <caption className="text-left text-xs font-semibold tracking-wide text-fg-muted uppercase">
                        <span className="sr-only">Round {n}, </span>
                        {courtLabel(game)}
                        {game.singles && " · singles"}
                      </caption>
                      <thead className="sr-only">
                        <tr>
                          <th scope="col">Side</th>
                          <th scope="col">Games</th>
                        </tr>
                      </thead>
                      <tbody>
                        {([1, 2] as const).map((side) => {
                          const games = game.score ? Number(side === 1 ? game.score.side1 : game.score.side2) : null;
                          return (
                            <tr
                              key={side}
                              className={cx(
                                "border-b border-border last:border-0",
                                winner === side ? "font-bold" : winner !== 0 && "text-fg-muted",
                              )}
                            >
                              <th scope="row" className="py-2 pr-3 font-[weight:inherit] wrap-anywhere">
                                <span className="flex items-center gap-2">
                                  <span>
                                    <SideNames side={side === 1 ? game.side1 : game.side2} />
                                  </span>
                                  {winner === side && (
                                    <span role="img" aria-label="won">
                                      ✓
                                    </span>
                                  )}
                                </span>
                              </th>
                              <td className="w-14 py-2 text-center font-display text-3xl leading-none font-black tabular-nums">
                                {games ?? (
                                  <>
                                    <span aria-hidden="true" className="text-fg-muted">
                                      –
                                    </span>
                                    <span className="sr-only">no score yet</span>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
