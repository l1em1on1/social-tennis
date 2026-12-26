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
    <Note tone="warning" label="Stage held up">
      <p className="font-semibold">
        Stage {stageNumber} ended on {formatDate(endDate)}
        {waiting ? " and is held up" : " and is waiting to close"}
      </p>
      {waiting ? (
        <>
          <ul className="list-disc pl-5">
            {unscored.map((game) => (
              <li key={game.gameId}>No score yet: {game.label}</li>
            ))}
            {queried.map((game) => (
              <li key={game.gameId}>Score not agreed: {game.label}</li>
            ))}
            {ties.map((tie) => (
              <li key={`${tie.division}:${tie.teamIds.join()}`}>
                A tie in Division {tie.division}: {tie.names.join(", ")}
              </li>
            ))}
            {partnersLeaving.map((team) => (
              <li key={team.teamId}>A new partner for {team.name}</li>
            ))}
          </ul>
          <p className="text-fg-muted">The manager sorts these out, then closes the Stage. Nobody moves until then.</p>
        </>
      ) : (
        <p className="text-fg-muted">Everything is settled: the manager closes it next.</p>
      )}
    </Note>
  );
}
