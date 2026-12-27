import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { courtLabel, type DrawPlace, type SocialDraw } from "@/lib/social";
import { hhmm } from "@/lib/times";

/**
 * A partner to a line (a name broken across two lines reads as unfinished),
 * heard as one: "Alex Morgan and Sam Morgan".
 */
export function SideNames({ side }: { side: readonly DrawPlace[] }): ReactNode {
  return side.map((place, index) => (
    // A name that wraps hangs its later lines, so where one partner ends and the next begins still shows.
    <span key={index} className="block pl-3 -indent-3">
      {/* Spaced both sides, so its text reads as heard too: "Alex Morgan and Sam Morgan". */}
      {index > 0 && <span className="sr-only">{" and "}</span>}
      {place.empty || !place.name ? "Empty place" : place.name}
    </span>
  ));
}

/** 0 for a level one, or one with no score. */
const winnerOf = (score: { side1: number; side2: number } | null): 0 | 1 | 2 =>
  !score ? 0 : score.side1 > score.side2 ? 1 : score.side2 > score.side1 ? 2 : 0;

/**
 * The winner's side is bold, with a tick heard as "won", so colour is never the
 * only sign. Each is a table named by its round and court, so a screen reader
 * can find one among many.
 */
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
      {draw.rounds.map((round) => {
        const n = round.round;
        return (
          <div key={n} className="flex flex-col gap-1">
            <h4 id={`${heading}-${n}`} className="text-sm font-bold">
              Round {n} · {hhmm(round.startTime)}
            </h4>
            <ul aria-labelledby={`${heading}-${n}`} className="flex flex-col gap-2">
              {round.games.map((game) => {
                const court = courtLabel(game) + (game.singles ? " · singles" : "");
                if (!hasScores) {
                  return (
                    <li key={game.court} className="rounded-md border border-border px-3 py-2">
                      <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">{court}</p>
                      <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 wrap-anywhere">
                        <div>
                          <SideNames side={game.side1} />
                        </div>
                        <span className="text-sm font-bold text-fg-muted">
                          <span aria-hidden="true">v</span>
                          <span className="sr-only">against</span>
                        </span>
                        <div>
                          <SideNames side={game.side2} />
                        </div>
                      </div>
                    </li>
                  );
                }
                const winner = winnerOf(game.score);
                return (
                  <li key={game.court} className="rounded-md border border-border px-3 pt-1.5">
                    <table className="w-full border-collapse text-left">
                      <caption className="text-left text-xs font-semibold tracking-wide text-fg-muted uppercase">
                        <span className="sr-only">Round {n}, </span>
                        {court}
                      </caption>
                      <thead className="sr-only">
                        <tr>
                          <th scope="col">Side</th>
                          <th scope="col">Games</th>
                        </tr>
                      </thead>
                      <tbody>
                        {([1, 2] as const).map((side) => {
                          const games = game.score ? (side === 1 ? game.score.side1 : game.score.side2) : null;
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
