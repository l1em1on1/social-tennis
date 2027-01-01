import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { clubRatingsWords as words, isProvisional } from "@/words/club-ratings";

type Schemas = components["schemas"];

export function ClubRatingsTable({ players }: { players: Schemas["RatedClubPlayer"][] }): ReactNode {
  return (
    <div className="overflow-x-auto rounded-md bg-surface shadow-card">
      <table aria-label={words.title} className="w-full text-right text-sm tabular-nums">
        <thead className="bg-court text-xs text-court-fg">
          <tr>
            <th scope="col" className="px-2 py-3 text-left">
              {words.name}
            </th>
            <th scope="col" className="px-2">
              {words.doubles}
            </th>
            <th scope="col" className="px-2">
              {words.singles}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {players.map((player) => (
            <tr key={player.playerId} className="align-top">
              <th scope="row" className="px-2 py-3 text-left wrap-anywhere">
                {player.name}
                <span className="block text-xs font-normal text-fg-muted">
                  {words.level(player.level)}
                  {player.unclaimed && <> · {words.unclaimed}</>}
                </span>
              </th>
              <RatingCell {...player.doubles} />
              <RatingCell {...player.singles} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RatingCell({ rating, results, lastRatedOn }: Schemas["ClubRatingFromResults"]): ReactNode {
  if (rating === null) return <td className="px-2 py-3 text-xs text-fg-muted">{words.pending}</td>;
  return (
    <td className="px-2 py-3 text-xs text-fg-muted">
      <span className="block text-base font-bold text-fg">{rating.toLocaleString("en-GB")}</span>
      {isProvisional(results) && <span className="block">{words.provisional}</span>}
      <span className="block">{results === null ? words.unknown : words.results(results)}</span>
      {lastRatedOn && (
        <span className="block">
          {words.latest}
          <time className="whitespace-nowrap" dateTime={lastRatedOn}>
            {formatDate(lastRatedOn)}
          </time>
        </span>
      )}
    </td>
  );
}
