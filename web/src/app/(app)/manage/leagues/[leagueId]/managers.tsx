import { grantRole } from "@/words/club-roles";
import type { ReactNode } from "react";
import { GiveToManager, ManagersCard, NobodyToGiveTo } from "@/components/managers-card";
import { assignLeagueManager, unassignLeagueManager } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import type { League } from "./roster";

/**
 * A manager of its Club gives it to any member, making them a League manager;
 * its own managers give it to another League manager, and take it from the
 * others.
 */
export function LeagueManagers({
  league,
  couldManage,
  viewerId,
}: {
  league: League;
  couldManage: components["schemas"]["GetLeagueAddableManagersResponse"]["managers"];
  viewerId: string;
}): ReactNode {
  const run = { field: "leagueId", id: league.id, name: league.name } as const;
  return (
    <ManagersCard
      run={run}
      managers={league.managers}
      runsClub={league.runsClub}
      viewerId={viewerId}
      intro={
        league.managers.length === 0
          ? "Run by the club's managers."
          : league.runsClub
            ? "They run this league. The club's managers run it too."
            : "Those who run this league, beside the club's managers."
      }
      listLabel="Managers of this league"
      unnamed="manager"
      remove={unassignLeagueManager}
    >
      {couldManage.length === 0 ? (
        <NobodyToGiveTo>
          {league.runsClub
            ? `Everyone with a player in ${league.clubName} runs this league.`
            : `Every league manager at ${league.clubName} runs it already. A manager of the club can make someone else one.`}
        </NobodyToGiveTo>
      ) : (
        <GiveToManager
          run={run}
          action={assignLeagueManager}
          id="add-manager"
          label="Give this league to"
          hint={
            league.runsClub
              ? "Anyone with a player in the club. They run this league, and become a league manager here if they aren't one."
              : "One of the club's league managers. They run it beside you."
          }
          placeholder={league.runsClub ? "Pick a member…" : "Pick a league manager…"}
          candidates={couldManage}
          submitLabel={league.runsClub ? grantRole("LeagueManager") : "Give them the league"}
        />
      )}
    </ManagersCard>
  );
}
