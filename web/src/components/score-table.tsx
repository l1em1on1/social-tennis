import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { scoreFormWords } from "@/words/score-entry";
import { resultWords } from "@/words/game";

type SetScore = components["schemas"]["SetScore"];

function cell(set: SetScore, side: 0 | 1): string {
  const games = side === 0 ? set.first : set.second;
  if (set.matchTiebreak) {
    return `[${games}]`;
  }
  const mine = side === 0 ? set.firstTiebreak : set.secondTiebreak;
  const theirs = side === 0 ? set.secondTiebreak : set.firstTiebreak;
  return mine !== null && mine !== undefined && theirs !== null && theirs !== undefined && mine < theirs ? `${games}(${mine})` : `${games}`;
}

/**
 * The winner's row is in bold with a tick and named in words below, so colour
 * is never the only signal.
 */
export function ScoreTable({
  sides,
  sets,
  winner,
  games = false,
}: {
  sides: [string, string];
  sets: SetScore[];
  /** Null when it was level. */
  winner: number | null;
  /** The one set is the games each side won. */
  games?: boolean;
}): ReactNode {
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">{games ? resultWords.table.games : resultWords.table.caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{resultWords.table.side}</th>
          {sets.map((set, index) => (
            <th key={index} scope="col">
              {games
                ? resultWords.table.games
                : set.matchTiebreak
                  ? scoreFormWords.set.matchTiebreak
                  : scoreFormWords.set.numbered(index + 1)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sides.map((name, side) => {
          const won = winner === side + 1;
          return (
            <tr key={side} className={cx("border-b border-border last:border-0", won ? "font-bold" : "text-fg-muted")}>
              <th scope="row" className="py-2 pr-3 font-[weight:inherit] wrap-anywhere">
                {name} {won && <span aria-label={resultWords.table.won}>✓</span>}
              </th>
              {sets.map((set, index) => (
                <td key={index} className="w-14 py-2 text-center font-display text-3xl leading-none font-black tabular-nums">
                  {cell(set, side as 0 | 1)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
