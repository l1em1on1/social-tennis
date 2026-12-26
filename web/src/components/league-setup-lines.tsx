import type { ReactNode } from "react";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDates } from "@/lib/dates";
import { describeScoreFormat, describeStructure } from "@/lib/league";

export function LeagueSetupLines({ setup }: { setup: components["schemas"]["LeagueSetup"] }): ReactNode {
  return (
    <>
      <p>{describeScoreFormat(setup.scoreFormat)}</p>
      <p>
        <Phrases>{describeStructure(setup)}</Phrases>
      </p>
      {setup.confirmScores && <p>The other side confirms each score</p>}
      <p>{formatDates(setup.startDate, setup.endDate)}</p>
    </>
  );
}
