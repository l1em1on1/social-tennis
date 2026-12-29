import { ladderWords as words } from "@/words/ladder";
import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { Note } from "@/components/ui/note";

/** Not a live region: it says how things stand when the page loads. */
export function HeldUpBanner({
  stageNumber,
  endDate,
  unscored,
  ties,
  partnersLeaving = [],
  queried = [],
}: {
  stageNumber: number;
  endDate: string;
  unscored: { gameId: string; label: string }[];
  /** A middle Division can have two, for first and for last. */
  ties: { division: number; teamIds: string[]; names: string[] }[];
  partnersLeaving?: { teamId: string; name: string }[];
  queried?: { gameId: string; label: string }[];
}): ReactNode {
  const waiting = unscored.length > 0 || ties.length > 0 || partnersLeaving.length > 0 || queried.length > 0;
  return (
    <Note tone="warning" label={words.held}>
      <p className="font-semibold">{words.closed({ stage: stageNumber, date: formatDate(endDate), waiting })}</p>
      {waiting ? (
        <>
          <ul className="list-disc pl-5">
            {unscored.map((game) => (
              <li key={game.gameId}>{words.unscored(game.label)}</li>
            ))}
            {queried.map((game) => (
              <li key={game.gameId}>{words.queried(game.label)}</li>
            ))}
            {ties.map((tie) => (
              <li key={`${tie.division}:${tie.teamIds.join()}`}>{words.tie({ division: tie.division, names: tie.names })}</li>
            ))}
            {partnersLeaving.map((team) => (
              <li key={team.teamId}>{words.partner(team.name)}</li>
            ))}
          </ul>
          <p className="text-fg-muted">{words.decide}</p>
        </>
      ) : (
        <p className="text-fg-muted">{words.settled}</p>
      )}
    </Note>
  );
}
