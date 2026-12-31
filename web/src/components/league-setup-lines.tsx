import { ladderWords as words } from "@/words/ladder";
import type { ReactNode } from "react";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDates } from "@/lib/dates";
import { describeScoreFormat, describeStructure } from "@/words/league-setup";

export function LeagueSetupLines({ setup }: { setup: components["schemas"]["LeagueSetup"] }): ReactNode {
  return (
    <>
      <p>{describeScoreFormat(setup.scoreFormat)}</p>
      <p>
        <Phrases>{describeStructure(setup)}</Phrases>
      </p>
      {setup.confirmScores && <p>{words.confirm}</p>}
      <p>{formatDates(setup.startDate, setup.endDate)}</p>
    </>
  );
}
