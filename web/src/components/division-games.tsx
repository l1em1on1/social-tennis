import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import { UnderVersus, Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";

type LadderGame = Pick<components["schemas"]["LadderGame"], "id" | "date" | "startTime" | "court" | "score" | "notPlayed"> & {
  /** Who plays whom, the reader's own side first. */
  sides: [first: string, second: string];
  /** The reader plays in it: shown in bold. */
  ours: boolean;
  /** Its Score from the side named first, once there is one. */
  result: string | null;
};

/** One set, played out: short enough to sit beside the names on a phone. Anything longer goes under them. */
function isShort(score: LadderGame["score"]): boolean {
  return score?.sets.length === 1 && !score.retired;
}

/** A Division's Games on the ladder, under its Standings, each opening its Match screen. */
export function DivisionGames({ division, games }: { division: number; games: LadderGame[] }): ReactNode {
  return (
    <>
      <h3 className="mt-3 text-sm font-semibold">
        Games <span className="font-normal text-fg-muted">· {games.length}</span>
      </h3>
      <ul aria-label={`Division ${division} Games`} className="divide-y divide-border text-sm">
        {games.map(({ id, sides, ours, result, score, notPlayed, date, startTime, court }) => {
          const short = isShort(score);
          return (
            <LinkRow
              key={id}
              href={`/games/${id}`}
              title={
                ours ? (
                  <strong>
                    <Versus sides={sides} />
                  </strong>
                ) : (
                  <Versus sides={sides} />
                )
              }
              aside={
                <>
                  {result && short && <span className="font-mono text-base font-semibold">{result}</span>}
                  {/* A score says it was played: a badge is for what it doesn't say. */}
                  {(!score || score.retired) && <ResultStatusBadge status={score ? "retirement" : notPlayed ? "void" : "pending"} />}
                </>
              }
            >
              {result && !short && (
                <UnderVersus>
                  <p className="font-mono font-semibold text-fg">{result}</p>
                </UnderVersus>
              )}
              {!score && !notPlayed && date && (
                <UnderVersus>
                  <p>
                    <Phrases>{describeArrangement(date, startTime, court)}</Phrases>
                  </p>
                </UnderVersus>
              )}
            </LinkRow>
          );
        })}
      </ul>
    </>
  );
}
