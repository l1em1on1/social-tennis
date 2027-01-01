import type { ReactNode } from "react";
import { PlayerStatsTable } from "@/components/player-stats-table";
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
    <section className="flex flex-col gap-2 md:max-w-184">
      <h3 className="text-xl font-black">{words.title}</h3>
      <PlayerStatsTable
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
