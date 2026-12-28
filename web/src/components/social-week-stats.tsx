import type { ReactNode } from "react";
import { formatDate } from "@/lib/dates";
import { cx } from "@/lib/cx";
import { signed } from "@/lib/signed";
import { andList } from "@/lib/list";
import { type SocialDraw } from "@/lib/social";
import { socialWeekStats } from "@/lib/social-week-stats";
import { socialStatsWords as stats, weekStatsWords as words } from "@/words/social-week-stats";

export function SocialWeekStats({ draw, yours }: { draw: SocialDraw; yours: ReadonlySet<string> }): ReactNode {
  const rows = socialWeekStats(draw);
  if (!rows.length) return null;
  const most = Math.max(...rows.map((row) => row.gamesFor));
  const leaders = rows.filter((row) => row.gamesFor === most);

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xl font-black">{words.title}</h3>
      <SocialStatsTable
        title={words.title}
        rows={rows.map(({ place, ...row }) => ({
          ...row,
          name: place.name,
          guest: place.guest,
          own: place.playerId !== null && yours.has(place.playerId),
        }))}
      />
      {leaders.length < rows.length && (
        <div className="rounded-md bg-surface-muted px-3 py-2 text-sm">
          <p className="flex items-center justify-between gap-2 font-bold">
            {words.mostGames}
            <span className="font-mono text-lg">{most}</span>
          </p>
          <p className="wrap-anywhere">{andList(leaders.map(({ place }) => place.name ?? ""))}</p>
        </div>
      )}
    </section>
  );
}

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

export function SocialStatsTable({
  title,
  rows,
  showWinRate = false,
}: {
  title: string;
  rows: StatsRow[];
  showWinRate?: boolean;
}): ReactNode {
  return (
    <>
      <p className="text-sm text-fg-muted">{words.order}</p>
      <div className="overflow-x-auto">
        <table aria-label={title} className="w-full border-collapse text-right text-sm tabular-nums">
          <thead className="bg-court text-xs whitespace-nowrap text-court-fg">
            <tr>
              <th scope="col" className="rounded-l-md px-2 py-2 text-left">
                {words.player}
              </th>
              <th scope="col" aria-label={words.played} className="px-1">
                {words.playedShort}
              </th>
              <th scope="col" aria-label={words.record} className="px-1">
                {words.recordShort}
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
                  <td className="px-1 font-mono whitespace-nowrap">
                    {wins}–{draws}–{losses}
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
      <p className="text-xs text-fg-muted">{words.guide}</p>
    </>
  );
}
