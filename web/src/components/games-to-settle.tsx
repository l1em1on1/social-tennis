import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import { DivisionMark } from "./division-mark";
import { LinkRow } from "./ui/link-row";
import { Versus } from "./ui/versus";

export function GamesToSettle({
  games,
  label = leagueManagerWords.unscored,
}: {
  games: { id: string; division: number; sides: [first: string, second: string] }[];
  label?: string;
}): ReactNode {
  return (
    <ul aria-label={label} className="divide-y divide-border text-sm">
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
          action={leagueManagerWords.settle}
        />
      ))}
    </ul>
  );
}
