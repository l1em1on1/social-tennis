import { gameListWords as words } from "@/words/game-lists";
import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge, resultStatus } from "@/components/result-status-badge";
import { LinkRow } from "@/components/ui/link-row";
import { Phrases } from "@/components/ui/phrases";
import { UnderVersus, Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";

type LadderGame = Pick<components["schemas"]["LadderGame"], "id" | "date" | "startTime" | "court" | "score" | "notPlayed"> & {
  /** The reader's own first. */
  sides: [first: string, second: string];
  ours: boolean;
  withdrawn: boolean;
  /** From the side named first. */
  result: string | null;
};

/**
 * Short enough to sit beside the names on a phone. Anything longer goes under
 * them.
 */
function isShort(score: LadderGame["score"]): boolean {
  return score?.sets.length === 1 && !score.retired;
}

/**
 * "Score needed" is only on the reader's own: anyone else's still to play says
 * when it's agreed for.
 */
export function DivisionGames({ division, games }: { division: number; games: LadderGame[] }): ReactNode {
  return (
    <>
      <h3 className="mt-3 text-sm font-semibold">
        {words.games} <span className="font-normal text-fg-muted">· {games.length}</span>
      </h3>
      <ul aria-label={words.divisionGames(division)} className="divide-y divide-border text-sm">
        {games.map((game) => {
          const { id, sides, ours, result, score, date, startTime, court } = game;
          const status = resultStatus(game);
          const open = status === "pending";
          const short = isShort(score);
          const names = <Versus sides={sides} />;
          return (
            <LinkRow
              key={id}
              href={`/games/${id}`}
              title={ours ? <strong>{names}</strong> : names}
              aside={
                <>
                  {result && short && <span className="font-mono text-base font-semibold">{result}</span>}
                  {/* A score says it was played: a badge is for what it doesn't say. */}
                  {status !== "played" && (!open || ours) && <ResultStatusBadge status={status} />}
                </>
              }
            >
              {result && !short && (
                <UnderVersus>
                  <p className="font-mono font-semibold text-fg">{result}</p>
                </UnderVersus>
              )}
              {open && (date || !ours) && (
                <UnderVersus>
                  <p>{date ? <Phrases>{describeArrangement(date, startTime, court)}</Phrases> : words.notPlayedYet}</p>
                </UnderVersus>
              )}
            </LinkRow>
          );
        })}
      </ul>
    </>
  );
}
