import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { PlayerStatsTable } from "@/components/player-stats-table";
import { Card } from "@/components/ui/card";
import { withSocialTotals } from "@/lib/social-week-stats";
import { clubStatsWords as words } from "@/words/club-stats";
import { leagueStatsWords } from "@/words/league-stats";

export function StatsSummary({
  data,
  league = false,
}: {
  data: components["schemas"]["GetClubStatsResponse"];
  league?: boolean;
}): ReactNode {
  return (
    <>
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
          <PlayerStatsTable
            title={words.table}
            league={league}
            showWinRate
            rows={data.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: false }))}
          />
        ) : (
          <p>{words.guests}</p>
        )}
      </Card>
    </>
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
