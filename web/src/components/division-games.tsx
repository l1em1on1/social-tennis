import type { ReactNode } from "react";
import { describeArrangement } from "@/components/game-arrangement";
import { ResultStatusBadge } from "@/components/result-status-badge";
import { LinkRow } from "@/components/ui/link-row";
import type { components } from "@/lib/api/schema";

type LadderGame = Pick<components["schemas"]["LadderGame"], "id" | "date" | "startTime" | "court" | "score" | "notPlayed"> & {
  /** Who plays whom, the reader's own side first. */
  label: string;
  /** The reader plays in it: shown in bold. */
  ours: boolean;
  /** Its Score from the side named first, once there is one. */
  result: string | null;
};

/**
 * A Division's Games on the ladder, under its Standings, each opening its Match screen. "Score needed" is only on the
 * reader's own; anyone else's still to play says when it's agreed for, or that it hasn't been played.
 */
export function DivisionGames({ division, games }: { division: number; games: LadderGame[] }) {
  return (
    <>
      <h3 className="mt-3 text-sm font-semibold">
        Games <span className="font-normal text-fg-muted">· {games.length}</span>
      </h3>
      <ul aria-label={`Division ${division} Games`} className="divide-y divide-border text-sm">
        {games.map(({ id, label, ours, result, score, notPlayed, date, startTime, court }) => {
          const open = !score && !notPlayed;
          return (
            <LinkRow
              key={id}
              href={`/games/${id}`}
              title={ours ? <strong>{label}</strong> : label}
              aside={
                <>
                  {result && <span className="font-mono text-xs">{result}</span>}
                  {(!open || ours) && (
                    <ResultStatusBadge status={score ? (score.retired ? "retirement" : "played") : notPlayed ? "void" : "pending"} />
                  )}
                </>
              }
            >
              {open && (date ? <p>{describeArrangement(date, startTime, court)}</p> : !ours && <p>Not played yet</p>)}
            </LinkRow>
          );
        })}
      </ul>
    </>
  );
}
