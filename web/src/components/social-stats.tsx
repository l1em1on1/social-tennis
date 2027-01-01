import type { ReactNode } from "react";
import { PlayerStatsTable } from "@/components/player-stats-table";
import { StatsColumn } from "@/components/stats-summary";
import { Card } from "@/components/ui/card";
import type { components } from "@/lib/api/schema";
import { withSocialTotals } from "@/lib/social-week-stats";
import { clubStatsWords } from "@/words/club-stats";
import { socialStatsWords as words } from "@/words/social-week-stats";

export function SocialStats({ data }: { data: components["schemas"]["GetSocialStatsResponse"] }): ReactNode {
  return (
    <StatsColumn>
      <p className="-mb-2 text-xl font-bold md:mb-0">
        {words.weeks(data.weeks)} · {words.results(data.results)}
      </p>
      {/* A phone has no width to spare for a card: there, only the table. */}
      <Card title={clubStatsWords.table} className="min-w-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none max-md:[&>header]:hidden">
        <div className="flex flex-col gap-2">
          <PlayerStatsTable
            title={words.title}
            rows={data.players.map((row) => withSocialTotals({ ...row, own: row.yours, guest: row.guestDate }))}
          />
          <p className="text-xs text-fg-muted">{words.guide}</p>
        </div>
      </Card>
    </StatsColumn>
  );
}
