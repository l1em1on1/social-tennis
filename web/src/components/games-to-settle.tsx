import type { ReactNode } from "react";
import { DivisionMark } from "./division-mark";
import { LinkRow } from "./ui/link-row";
import { Versus } from "./ui/versus";

/**
 * Games with no score, for whoever runs the League to settle: each row opens its Match screen, where it is recorded
 * or marked not played.
 */
export function GamesToSettle({ games }: { games: { id: string; division: number; sides: [first: string, second: string] }[] }): ReactNode {
  return (
    <ul aria-label="Games with no score" className="divide-y divide-border text-sm">
      {games.map((game) => (
        <LinkRow
          key={game.id}
          href={`/games/${game.id}`}
          title={
            <span className="flex items-center gap-3">
              <DivisionMark division={game.division} />{" "}
              <span className="min-w-0">
                <Versus sides={game.sides} />
              </span>
            </span>
          }
          action="Settle"
        />
      ))}
    </ul>
  );
}
