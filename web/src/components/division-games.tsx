import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge, resultStatus } from "@/components/result-status-badge";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import { Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";

type LadderGame = Pick<components["schemas"]["LadderGame"], "id" | "date" | "startTime" | "court" | "score" | "notPlayed"> & {
  /** Who plays whom, the reader's own side first. */
  sides: [first: string, second: string];
  /** The reader plays in it: shown in bold. */
  ours: boolean;
  /** Someone in it has left the League. */
  withdrawn: boolean;
  /** Its Score from the side named first, once there is one. */
  result: string | null;
};

/**
 * A Division's Games on the ladder, under its Standings, each opening its Match screen. "Score needed" is only on the
 * reader's own; anyone else's still to play says when it's agreed for, or that it hasn't been played.
 */
export function DivisionGames({ division, games }: { division: number; games: LadderGame[] }): ReactNode {
  return (
    <>
      <h3 className="mt-3 text-sm font-semibold">
        Games <span className="font-normal text-fg-muted">· {games.length}</span>
      </h3>
      <ul aria-label={`Division ${division} Games`} className="divide-y divide-border text-sm">
        {games.map((game) => {
          const { id, sides, ours, result, date, startTime, court } = game;
          const status = resultStatus(game);
          const open = status === "pending";
          const names = <Versus sides={sides} />;
          return (
            <LinkRow
              key={id}
              href={`/games/${id}`}
              title={ours ? <strong>{names}</strong> : names}
              aside={
                <>
                  {result && <span className="font-mono text-base font-semibold">{result}</span>}
                  {/* A score says it was played: a badge is for what it doesn't say. */}
                  {status !== "played" && (!open || ours) && <ResultStatusBadge status={status} />}
                </>
              }
            >
              {open &&
                (date ? (
                  <p>
                    <Phrases>{describeArrangement(date, startTime, court)}</Phrases>
                  </p>
                ) : (
                  !ours && <p>Not played yet</p>
                ))}
            </LinkRow>
          );
        })}
      </ul>
    </>
  );
}
