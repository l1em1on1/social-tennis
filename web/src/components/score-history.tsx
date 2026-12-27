import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { formatDate, formatInstant } from "@/lib/dates";
import { formatSets } from "@/lib/score";
import { scoreHistoryWords } from "@/words/game";

type Entry = components["schemas"]["ScoreHistoryEntry"];
type Snapshot = components["schemas"]["ScoreSnapshot"];

function who(entry: Entry): string {
  if (entry.kind !== "Overridden" && entry.kind !== "Recorded") {
    return entry.by ?? scoreHistoryWords.someone;
  }
  return scoreHistoryWords.manager(entry.by);
}

export function describeSnapshot(snapshot: Snapshot, sides: [string, string], playedOn?: string): string {
  const winner = sides[snapshot.winner - 1];
  return [
    formatSets(snapshot.sets),
    snapshot.retired ? scoreHistoryWords.wonByRetirement(winner) : scoreHistoryWords.won(winner),
    playedOn ? scoreHistoryWords.playedOn(formatDate(playedOn)) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ScoreHistory({ history, sides, timeZone }: { history: Entry[]; sides: [string, string]; timeZone: string }): ReactNode {
  return (
    <ol aria-label={scoreHistoryWords.label} className="flex flex-col gap-3 border-l-2 border-border pl-4">
      {history.map((entry, index) => {
        const moved = entry.before && entry.before.playedOn !== entry.after.playedOn;
        return (
          <li key={index} className="flex flex-col gap-1">
            <p className="text-sm">
              <strong>{who(entry)}</strong> {scoreHistoryWords.did[entry.kind]}{" "}
              <span className="text-fg-muted">· {formatInstant(entry.at, timeZone)}</span>
            </p>
            <p className="font-mono text-sm break-words">
              {entry.before && (
                <>
                  <del className="text-fg-muted">{describeSnapshot(entry.before, sides, moved ? entry.before.playedOn : undefined)}</del>{" "}
                  <span aria-hidden="true">→</span> <span className="sr-only">{scoreHistoryWords.to}</span>{" "}
                </>
              )}
              <ins className="no-underline">{describeSnapshot(entry.after, sides, moved ? entry.after.playedOn : undefined)}</ins>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
