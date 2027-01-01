import type { ReactNode } from "react";
import { PlayerStatsTable } from "@/components/player-stats-table";
import { Board, tileClasses } from "@/components/ui/board";
import { cx } from "@/lib/cx";
import { andList } from "@/lib/list";
import { type SocialDraw } from "@/lib/social";
import { socialWeekStats } from "@/lib/social-week-stats";
import { weekStatsWords as words } from "@/words/social-week-stats";

export function SocialWeekStats({ draw, yours }: { draw: SocialDraw; yours: ReadonlySet<string> }): ReactNode {
  const rows = socialWeekStats(draw);
  if (!rows.length) return null;
  const most = Math.max(...rows.map((row) => row.gamesFor));
  const leaders = rows.filter((row) => row.gamesFor === most);

  return (
    <section className="md:max-w-184">
      <Board title={words.title}>
        <PlayerStatsTable
          board
          title={words.title}
          rows={rows.map(({ place, ...row }) => ({
            ...row,
            name: place.name,
            guest: place.guest,
            own: place.playerId !== null && yours.has(place.playerId),
          }))}
        />
        {leaders.length < rows.length && (
          <div className="border-t border-board-fg/20 pt-3 text-sm">
            <p className="flex items-center justify-between gap-2 font-bold">
              {words.mostGames}
              <span className={cx(tileClasses(true), "h-8 min-w-8 px-1.5 font-mono text-lg")}>{most}</span>
            </p>
            <p className="wrap-anywhere">{andList(leaders.map(({ place }) => place.name ?? ""))}</p>
          </div>
        )}
      </Board>
    </section>
  );
}
