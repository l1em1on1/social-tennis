"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { formatDate } from "@/lib/dates";
import { cx } from "@/lib/cx";
import { signed } from "@/lib/signed";
import { compareDrawNames } from "@/lib/social";
import { socialStatsWords as stats, weekStatsWords as words, type StatsSort } from "@/words/social-week-stats";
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

/** Each column's first order. Equal rows keep the order they came in: most wins first, then games difference. */
const comparisons: Record<StatsSort, (a: StatsRow, b: StatsRow) => number> = {
  player: compareDrawNames,
  played: (a, b) => b.played - a.played,
  record: (a, b) => b.wins - a.wins,
  games: (a, b) => b.gamesFor - a.gamesFor,
  difference: (a, b) => b.difference - a.difference,
};

export function PlayerStatsTable({
  title,
  rows,
  showWinRate = false,
  league = false,
}: {
  title: string;
  rows: StatsRow[];
  showWinRate?: boolean;
  league?: boolean;
}): ReactNode {
  const labels = league ? leagueStatsWords : words;
  const [{ by, reversed }, setSort] = useState<{ by: StatsSort; reversed: boolean }>({ by: "record", reversed: false });
  const compare = comparisons[by];
  const sorted = [...rows].sort((a, b) => (reversed ? compare(b, a) : compare(a, b)));
  const heading = (column: StatsSort): Pick<SortHeadingProps, "order" | "ascendingFirst" | "onSort"> => ({
    order: column === by ? (reversed ? "reversed" : "first") : undefined,
    ascendingFirst: column === "player",
    onSort: () => setSort({ by: column, reversed: column === by && !reversed }),
  });

  return (
    <>
      <p className="text-sm text-fg-muted">{words.order[by][reversed ? "reversed" : "first"]}</p>
      <div className="overflow-x-auto">
        <table aria-label={title} className="w-full border-collapse text-right text-sm tabular-nums">
          <thead className="bg-court text-xs whitespace-nowrap text-court-fg">
            <tr>
              <SortHeading {...heading("player")} className="rounded-l-md" left>
                {words.player}
              </SortHeading>
              <SortHeading {...heading("played")} label={labels.played}>
                {words.playedShort}
              </SortHeading>
              <SortHeading {...heading("record")} label={labels.record}>
                {labels.recordShort}
              </SortHeading>
              <SortHeading {...heading("games")} label={words.gamesLabel}>
                {words.games}
              </SortHeading>
              <SortHeading {...heading("difference")} label={words.difference} className="rounded-r-md" buttonClassName="pr-2 pl-1">
                {words.differenceShort}
              </SortHeading>
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ name, guest, own, weeks, wins, draws, losses, gamesFor, gamesAgainst, played, difference }, index) => {
              return (
                <tr key={index} className={cx("border-b border-border", own && "bg-ball/20 font-bold")}>
                  <th scope="row" className="px-2 py-2 text-left wrap-anywhere">
                    {name}
                    {own && <span className="sr-only">{words.yours}</span>}
                    {guest && (
                      <span className="block text-xs font-normal">
                        {words.guest}
                        {typeof guest === "string" && <> · {formatDate(guest)}</>}
                      </span>
                    )}
                    {weeks !== undefined && !guest && <span className="block text-xs font-normal text-fg-muted">{stats.weeks(weeks)}</span>}
                  </th>
                  <td className="px-1">{played}</td>
                  <td className="px-1 font-mono whitespace-nowrap md:py-2">
                    {wins}–{!league && <>{draws}–</>}
                    {losses}
                    {(showWinRate || weeks !== undefined) && (
                      <span className="block font-sans text-xs font-normal text-fg-muted">{stats.winRate(wins, played)}</span>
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
      <p className="text-xs text-fg-muted">{labels.guide}</p>
    </>
  );
}

type SortHeadingProps = {
  order?: "first" | "reversed";
  ascendingFirst: boolean;
  onSort: () => void;
  label?: string;
  className?: string;
  buttonClassName?: string;
  left?: boolean;
  children: ReactNode;
};

function SortHeading({
  order,
  ascendingFirst,
  onSort,
  label,
  className,
  buttonClassName = "px-1",
  left = false,
  children,
}: SortHeadingProps): ReactNode {
  const ascending = (order === "first") === ascendingFirst;
  return (
    <th scope="col" aria-label={label} aria-sort={order && (ascending ? "ascending" : "descending")} className={cx("p-0", className)}>
      <button
        type="button"
        onClick={onSort}
        className={cx(
          // A narrow column's tap area reaches over the one before it, so names keep their room on a phone.
          "relative min-h-11 w-full cursor-pointer font-bold before:absolute before:inset-y-0 before:right-0 before:w-full before:min-w-11 hover:underline focus-visible:-outline-offset-2 focus-visible:outline-ball",
          order && "underline underline-offset-4",
          left ? "px-2 text-left" : cx("text-right", buttonClassName),
        )}
      >
        {children}
        {label && <span className="sr-only"> {label}</span>}
        {order && <Icon name={ascending ? "up" : "down"} className={cx("absolute bottom-0", left ? "left-4" : "right-1")} />}
      </button>
    </th>
  );
}
