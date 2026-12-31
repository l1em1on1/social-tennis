import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { clubRatingsWords as words, isProvisional } from "@/words/club-ratings";

type RatedPlayer = components["schemas"]["RatedClubPlayer"];

export function ClubRatingsTable({ players }: { players: RatedPlayer[] }): ReactNode {
  return (
    <div className="overflow-x-auto rounded-md bg-surface shadow-card">
      <table aria-label={words.title} className="w-full text-right text-sm tabular-nums">
        <thead className="bg-court text-xs text-court-fg">
          <tr>
            <th scope="col" className="px-2 py-3 text-left">
              {words.name}
            </th>
            <th scope="col" className="px-1">
              {words.rating}
            </th>
            <th scope="col" className="px-1">
              {words.results}
            </th>
            <th scope="col" className="px-2">
              {words.latest}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {players.map((player) => (
            <tr key={player.playerId}>
              <th scope="row" className="px-2 py-3 text-left wrap-anywhere">
                {player.name}
                <span className="block text-xs font-normal text-fg-muted">
                  {words.level(player.level)}
                  {player.unclaimed && <> · {words.unclaimed}</>}
                </span>
              </th>
              <td className="px-1 text-base font-bold">
                {player.rating?.toLocaleString("en-GB") ?? "—"}
                {player.rating !== null && isProvisional(player.results) && (
                  <span className="block text-xs font-normal text-fg-muted">{words.provisional}</span>
                )}
              </td>
              <td className="px-1">{player.results ?? "—"}</td>
              <td className="max-w-24 px-2 text-xs">
                {player.lastRatedOn ? (
                  <time dateTime={player.lastRatedOn}>{formatDate(player.lastRatedOn)}</time>
                ) : player.rating === null ? (
                  words.pending
                ) : player.results === 0 ? (
                  words.start
                ) : (
                  words.unknown
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
