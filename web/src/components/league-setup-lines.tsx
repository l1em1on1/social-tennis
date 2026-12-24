import type { ReactNode } from "react";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatDates } from "@/lib/dates";
import { describeScoreFormat, describeStructure } from "@/lib/league";

/** How a League is played, as its manager set it up: a Game's format, its Divisions and Stages, and its dates. */
export function LeagueSetupLines({ setup }: { setup: components["schemas"]["LeagueSetup"] }): ReactNode {
  return (
    <>
      <p>{describeScoreFormat(setup.scoreFormat)}</p>
      <p>
        <Phrases>{describeStructure(setup)}</Phrases>
      </p>
      <p>{formatDates(setup.startDate, setup.endDate)}</p>
    </>
  );
}
