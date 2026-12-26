import type { ReactNode } from "react";
import { GiveToManager, ManagersCard, NobodyToGiveTo } from "@/components/managers-card";
import { assignSocialManager, unassignSocialManager } from "@/lib/actions/socials";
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
  /** So their own row has no Remove unless they run the Club. */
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
      intro={
        managers.length === 0
          ? "Run by the club's managers."
          : runsClub
            ? "They run this social. The club's managers run it too."
            : "Those who run this social, beside the club's managers."
      }
      listLabel={`Managers of ${social.name}`}
      unnamed="social manager"
      remove={unassignSocialManager}
    >
      {!social.ended &&
        (couldRun.length === 0 ? (
          <NobodyToGiveTo>
            {managers.length === 0
              ? `${social.clubName} has no social managers to give it to. Make someone one on Manage, from their role.`
              : `Every social manager at ${social.clubName} runs it already.`}
          </NobodyToGiveTo>
        ) : (
          <GiveToManager
            run={run}
            action={assignSocialManager}
            id="give-social"
            label="Give this social to"
            hint="One of the club's social managers. They run it beside you."
            placeholder="Pick a social manager…"
            candidates={couldRun}
            submitLabel="Give them the social"
          />
        ))}
    </ManagersCard>
  );
}
