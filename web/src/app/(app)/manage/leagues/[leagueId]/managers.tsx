import { leagueManagerWords } from "@/words/league-management";
import { grantRole } from "@/words/club-roles";
import type { ReactNode } from "react";
import { GiveToManager, ManagersCard, NobodyToGiveTo } from "@/components/managers-card";
import { assignLeagueManager, unassignLeagueManager } from "@/lib/actions/league-managers";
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
          ? leagueManagerWords.clubRun
          : league.runsClub
            ? leagueManagerWords.managersHint
            : leagueManagerWords.colleagues
      }
      listLabel={leagueManagerWords.managers}
      unnamed={leagueManagerWords.manager}
      remove={unassignLeagueManager}
    >
      {couldManage.length === 0 ? (
        <NobodyToGiveTo>
          {league.runsClub ? leagueManagerWords.allManagers(league.clubName) : leagueManagerWords.noManagers(league.clubName)}
        </NobodyToGiveTo>
      ) : (
        <GiveToManager
          run={run}
          action={assignLeagueManager}
          id="add-manager"
          label={leagueManagerWords.give}
          hint={league.runsClub ? leagueManagerWords.giveHint : leagueManagerWords.assignHint}
          placeholder={league.runsClub ? leagueManagerWords.pickMember : leagueManagerWords.pickManager}
          candidates={couldManage}
          submitLabel={league.runsClub ? grantRole("LeagueManager") : leagueManagerWords.assign}
        />
      )}
    </ManagersCard>
  );
}
