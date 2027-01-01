import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { tileClasses } from "@/components/ui/board";
import { cx } from "@/lib/cx";
import { signed } from "@/lib/signed";
import { socialStatsWords as stats, weekStatsWords as words } from "@/words/social-week-stats";
import { leagueStatsWords } from "@/words/league-stats";

type StatsRow = {
  name: string | null;
  guest: boolean | string | null;
  own: boolean;
  weeks?: number;
  played: number;
  difference: number;
  wins: number;
  draws: number;
  losses: number;
  gamesFor: number;
  gamesAgainst: number;
};

export function PlayerStatsTable({
  title,
  rows,
  showWinRate = false,
  league = false,
  board = false,
}: {
  title: string;
  rows: StatsRow[];
  showWinRate?: boolean;
  league?: boolean;
  /** On a `Board`, in its colours. */
  board?: boolean;
}): ReactNode {
  const muted = board ? "text-board-fg/70" : "text-fg-muted";
  const labels = league ? leagueStatsWords : words;
  return (
    <>
      <p className={cx("text-sm", muted)}>{words.order}</p>
      <div className="overflow-x-auto">
        <table aria-label={title} className="w-full border-collapse text-right text-sm tabular-nums">
          <thead className={cx("text-xs whitespace-nowrap", board ? muted : "bg-court text-court-fg")}>
            <tr>
              <th scope="col" className="rounded-l-md px-2 py-2 text-left">
                {words.player}
              </th>
              <th scope="col" aria-label={labels.played} className="px-1">
                {words.playedShort}
              </th>
              <th scope="col" aria-label={labels.record} className="px-1">
                {labels.recordShort}
              </th>
              <th scope="col" aria-label={words.gamesLabel} className="px-1">
                {words.games}
              </th>
              <th scope="col" aria-label={words.difference} className="rounded-r-md pr-2 pl-1">
                {words.differenceShort}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, guest, own, weeks, wins, draws, losses, gamesFor, gamesAgainst, played, difference }, index) => {
              return (
                <tr
                  key={index}
                  className={cx(board ? own && "font-bold text-ball" : cx("border-b border-border", own && "bg-ball/20 font-bold"))}
                >
                  <th scope="row" className="px-2 py-2 text-left wrap-anywhere">
                    {name}
                    {own && <span className="sr-only">{words.yours}</span>}
                    {guest && (
                      <span className="block text-xs font-normal">
                        {words.guest}
                        {typeof guest === "string" && <> · {formatDate(guest)}</>}
                      </span>
                    )}
                    {weeks !== undefined && !guest && <span className={cx("block text-xs font-normal", muted)}>{stats.weeks(weeks)}</span>}
                  </th>
                  <td className="px-1">{played}</td>
                  <td className="px-1 font-mono whitespace-nowrap">
                    <span className={cx(board && tileClasses(own), board && "h-8 px-1.5")}>
                      {wins}–{!league && <>{draws}–</>}
                      {losses}
                    </span>
                    {(showWinRate || weeks !== undefined) && (
                      <span className={cx("block font-sans text-xs font-normal", muted)}>{stats.winRate(wins, played)}</span>
                    )}
                  </td>
                  <td className="px-1 font-mono whitespace-nowrap">
                    {gamesFor}–{gamesAgainst}
                  </td>
                  <td className="pr-2 pl-1">{signed(difference)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={cx("text-xs", muted)}>{labels.guide}</p>
    </>
  );
}
