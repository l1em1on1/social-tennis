import { socialManagerWords as words } from "@/words/social-management";
import type { ReactNode } from "react";
import { GiveToManager, ManagersCard, NobodyToGiveTo } from "@/components/managers-card";
import { assignSocialManager, unassignSocialManager } from "@/lib/actions/social-people";
import type { components } from "@/lib/api/schema";

/**
 * Only someone holding the Social manager role is offered. Its own managers
 * can't take it from themselves: a manager of the Club does that.
 */
export function SocialManagers({
  social,
  couldRun,
  viewerId,
}: {
  social: {
    id: string;
    name: string;
    clubName: string;
    ended: boolean;
    managers: components["schemas"]["SocialManagerSummary"][];
    /** Sees emails, and takes it from anyone, themselves too. */
    runsClub: boolean;
  };
  /** One per login. The email is for a Club manager. */
  couldRun: { userId: string; names: string[]; email: string | null }[];
  /** Their own row has no Remove unless they run the Club. */
  viewerId: string;
}): ReactNode {
  const { managers, runsClub } = social;
  const run = { field: "socialId", id: social.id, name: social.name } as const;
  return (
    <ManagersCard
      run={run}
      managers={managers}
      runsClub={runsClub}
      viewerId={viewerId}
      intro={managers.length === 0 ? words.clubRun : runsClub ? words.runsClub : words.colleagues}
      listLabel={words.list(social.name)}
      unnamed={words.role}
      remove={unassignSocialManager}
    >
      {!social.ended &&
        (couldRun.length === 0 ? (
          <NobodyToGiveTo>{managers.length === 0 ? words.nobody(social.clubName) : words.everyone(social.clubName)}</NobodyToGiveTo>
        ) : (
          <GiveToManager
            run={run}
            action={assignSocialManager}
            id="give-social"
            label={words.give}
            hint={words.giveHint}
            placeholder={words.pick}
            candidates={couldRun}
            submitLabel={words.submit}
          />
        ))}
    </ManagersCard>
  );
}
