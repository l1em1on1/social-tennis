import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { PlayerStatsTable } from "@/components/player-stats-table";
import { Card } from "@/components/ui/card";
import { withSocialTotals } from "@/lib/social-week-stats";
import { clubStatsWords as words } from "@/words/club-stats";
import { leagueStatsWords } from "@/words/league-stats";

/** Narrow enough to follow a row from a name to its numbers. */
export function StatsColumn({ children }: { children: ReactNode }): ReactNode {
  return <div className="flex w-full max-w-184 min-w-0 flex-col gap-4">{children}</div>;
}

export function StatsSummary({ data, league = false }: { data: components["schemas"]["StatsResponse"]; league?: boolean }): ReactNode {
  return (
    <StatsColumn>
      <div className="flex flex-col gap-2">
        <dl className="grid grid-cols-3 divide-x divide-border rounded-md bg-surface py-3 text-center shadow-card">
          <Total label={words.players} value={data.players.length} />
          <Total label={league ? leagueStatsWords.matches : words.results} value={data.results} />
          <Total label={words.games} value={data.games} />
        </dl>
        <p className="text-sm text-fg-muted">{league ? leagueStatsWords.explanation : words.explanation}</p>
      </div>
      <Card title={words.table} className="min-w-0">
        {data.players.length ? (
          <div className="md:flex md:flex-col md:gap-2">
            <PlayerStatsTable
              title={words.table}
              league={league}
              showWinRate
              rows={data.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: false }))}
            />
          </div>
        ) : (
          <p>{words.guests}</p>
        )}
      </Card>
    </StatsColumn>
  );
}

function Total({ label, value }: { label: string; value: number }): ReactNode {
  return (
    <div className="flex flex-col-reverse justify-end px-1">
      <dt className="text-sm">{label}</dt>
      <dd className="text-3xl font-black tabular-nums">{value}</dd>
    </div>
  );
}
