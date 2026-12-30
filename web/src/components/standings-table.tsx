import { standingsWords as words } from "@/words/standings";
import { withdrawalWords } from "@/words/league-withdrawal";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { signed } from "@/lib/signed";
import { cx } from "@/lib/cx";
import { STANDINGS_MODES } from "@/words/league-setup";

type Standing = components["schemas"]["LadderStanding"];

/** In words beside the arrow: colour is never the only signal. */
function Move({ standing, results }: { standing: Standing; results: boolean }): ReactNode {
  if (!results) return null;
  switch (standing.move) {
    case "Up":
      return <span className="font-semibold whitespace-nowrap text-success">{words.up}</span>;
    case "Down":
      return <span className="font-semibold whitespace-nowrap text-danger">{words.down}</span>;
    case "Stays":
      return <span className="whitespace-nowrap text-fg-muted">{words.stays}</span>;
    default:
      return <span className="font-semibold whitespace-nowrap text-warning">{words.tied}</span>;
  }
}

/**
 * Teams the tie-breaks can't separate share a rank (=2); where that decides who
 * moves, it says "tied", for the Manager to settle at close. A Foursomes
 * Division's Players level where it decides a move say who goes, and a Game not
 * played leaves the whole Division to the Manager.
 */
export function StandingsTable({
  number,
  standings,
  names,
  mine = [],
  withdrawn = [],
  foursomes,
}: {
  number: number;
  standings: Standing[];
  /** Ranked by games banked. */
  foursomes?: { gameNotPlayed: boolean };
  /** By Team id. */
  names: Record<string, string>;
  /** The Acting Player's Team. */
  mine?: string[];
  /** Marked beside their name until the close takes them off the ladder. */
  withdrawn?: string[];
}): ReactNode {
  const results = standings.some((standing) => standing.played > 0);
  // The API sends points only where they rank (StandingsMode.BonusPoints). Their column fits a
  // phone because the numbers' columns are only as wide as their figures (one digit for P, W, L).
  const points = standings.some((standing) => standing.points != null);
  const rule = foursomes
    ? foursomes.gameNotPlayed
      ? words.missing
      : words.banking
    : STANDINGS_MODES.find((mode) => mode.value === (points ? "BonusPoints" : "Standard"))!.rule;
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{words.caption(number)}</caption>
        <thead className="text-xs text-fg-muted">
          <tr>
            <th scope="col" className="w-6 py-1 font-medium">
              <span className="sr-only">{words.place}</span>
            </th>
            <th scope="col" className="py-1 font-medium">
              {foursomes ? words.player : words.team}
            </th>
            <th scope="col" className="w-5 py-1 text-center font-medium">
              <abbr title={words.played}>{words.playedShort}</abbr>
            </th>
            {foursomes ? (
              <th scope="col" className="w-14 py-1 text-center font-medium">
                <abbr title={words.banked}>{words.bankedShort}</abbr>
              </th>
            ) : (
              <>
                <th scope="col" className="w-5 py-1 text-center font-medium">
                  <abbr title={words.won}>{words.wonShort}</abbr>
                </th>
                <th scope="col" className="w-5 py-1 text-center font-medium">
                  <abbr title={words.lost}>{words.lostShort}</abbr>
                </th>
                <th scope="col" className="w-7 py-1 text-center font-medium">
                  <abbr title={words.difference}>±</abbr>
                </th>
              </>
            )}
            {points && (
              <th scope="col" className="w-7 py-1 text-center font-medium">
                <abbr title={words.points}>{words.pointsShort}</abbr>
              </th>
            )}
            <th scope="col" className="w-12 py-1 text-right font-medium">
              <span className="sr-only">{words.move}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {standings.map((standing) => (
            <tr
              key={standing.teamId}
              className={cx("border-t border-border", mine.includes(standing.teamId) ? "font-bold" : "font-medium")}
            >
              <td className="py-1.5 text-fg-muted tabular-nums">{results ? `${standing.tied ? "=" : ""}${standing.rank}` : "–"}</td>
              <th scope="row" className="py-1.5 pr-2 font-[weight:inherit] wrap-anywhere">
                {names[standing.teamId] ?? ""}
                {withdrawn.includes(standing.teamId) && (
                  <>
                    {" "}
                    <Badge>{withdrawalWords.withdrawn}</Badge>
                  </>
                )}
              </th>
              <td className="py-1.5 text-center tabular-nums">{standing.played}</td>
              {foursomes ? (
                <td className="py-1.5 text-center tabular-nums">{standing.gamesFor}</td>
              ) : (
                <>
                  <td className="py-1.5 text-center tabular-nums">{standing.won}</td>
                  <td className="py-1.5 text-center tabular-nums">{standing.lost}</td>
                  <td className="py-1.5 text-center tabular-nums">{signed(standing.gamesFor - standing.gamesAgainst)}</td>
                </>
              )}
              {points && <td className="py-1.5 text-center tabular-nums">{standing.points ?? 0}</td>}
              <td className="py-1.5 text-right text-xs">
                <Move standing={standing} results={results} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-fg-muted">{results ? words.rule(rule) : words.empty}</p>
    </div>
  );
}
