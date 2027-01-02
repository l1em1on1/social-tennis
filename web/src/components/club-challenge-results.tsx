import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Versus } from "@/components/ui/versus";
import type { components } from "@/lib/api/schema";
import { shownSetsOf } from "@/lib/challenges";
import { formatDate } from "@/lib/dates";
import { formatSets } from "@/lib/score";
import { challengeWords } from "@/words/challenges";
import { gameListWords } from "@/words/game-lists";

type Result = components["schemas"]["ClubChallengeResult"];

export function ClubChallengeResults({ results }: { results: Result[] }): ReactNode {
  const words = challengeWords.manage;
  return (
    <Card>
      {results.length > 0 ? (
        <ul aria-label={words.results} className="divide-y divide-border text-sm">
          {results.map((result) => (
            <ResultRow key={result.id} result={result} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{words.none}</p>
      )}
    </Card>
  );
}

function ResultRow({ result }: { result: Result }): ReactNode {
  const sides: [string, string] = [result.side1.join(" & "), result.side2.join(" & ")];
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold break-words">
          <Versus sides={sides} />
        </p>
        <p>
          <span className="font-mono">{formatSets(shownSetsOf(result.sets, result.scoreFormat))}</span> ·{" "}
          {result.winner === null ? challengeWords.results.level : challengeWords.manage.won(sides[result.winner - 1])}
          {result.retired ? gameListWords.retired : ""}
        </p>
        <p className="text-fg-muted">{formatDate(result.date)}</p>
      </div>
      <Badge tone={result.kind === "Counts" ? "accent" : "neutral"}>{challengeWords.kind[result.kind]}</Badge>
    </li>
  );
}
