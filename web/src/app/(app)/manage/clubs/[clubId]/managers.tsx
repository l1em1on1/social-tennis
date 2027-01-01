import type { ReactNode } from "react";
import { ActionRow } from "@/components/ui/action-row";
import { Badge } from "@/components/ui/badge";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Section } from "@/components/ui/section";
import { removeCoachingManagerRole, removeLeagueManagerRole, removeSocialManagerRole } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { ROLE_NAMES } from "@/words/club-roles";
import { manageWords } from "@/words/manage";

type ClubSummary = components["schemas"]["ClubSummary"];
type Role = components["schemas"]["ClubRoleSummary"];

function byPerson(roles: Role[]): [string, Role[]][] {
  const people = new Map<string, Role[]>();
  for (const role of roles) {
    people.set(role.userId, [...(people.get(role.userId) ?? []), role]);
  }
  return [...people];
}

/** An Admin chooses the Club's managers, so their role can't be taken here. */
export function ClubManagers({ club, roles }: { club: ClubSummary; roles: Role[] }): ReactNode {
  const people = byPerson(roles);
  return (
    <Section id="managers" title={manageWords.managers} count={people.length}>
      <p className="text-sm text-fg-muted">{manageWords.roles}</p>
      <ul className="divide-y divide-border">
        {people.map(([userId, held]) => {
          const { email } = held[0];
          return (
            <ActionRow
              key={userId}
              // The email is all that says who they are: never cut short.
              title={<span className="break-all">{email}</span>}
              actions={
                <RemoveRole
                  club={club}
                  userId={userId}
                  email={email}
                  roles={held.flatMap(({ role }) => (role === "Manager" ? [] : [role]))}
                />
              }
            >
              <ul aria-label={manageWords.rolesOf(email)} className="flex flex-wrap gap-1 pt-1">
                {held.map(({ role }) => (
                  <li key={role}>
                    <Badge tone={role === "Manager" ? "accent" : undefined}>{ROLE_NAMES[role]}</Badge>
                  </li>
                ))}
              </ul>
            </ActionRow>
          );
        })}
      </ul>
    </Section>
  );
}

const REMOVALS = {
  LeagueManager: removeLeagueManagerRole,
  SocialManager: removeSocialManagerRole,
  CoachingManager: removeCoachingManagerRole,
} as const;

/** Someone with a few has one button too, and its sheet asks which. */
function RemoveRole({
  club,
  userId,
  email,
  roles,
}: {
  club: ClubSummary;
  userId: string;
  email: string;
  roles: (keyof typeof REMOVALS)[];
}): ReactNode {
  const [first, ...others] = roles.map((role) => {
    const name = ROLE_NAMES[role].toLowerCase();
    return { action: REMOVALS[role], role, name, confirm: manageWords.confirm(name) };
  });
  if (!first) return null;
  const several = others.length > 0;
  return (
    <RemoveSheet
      label={several ? manageWords.removeRole(email) : manageWords.remove({ email, role: first.name })}
      title={several ? manageWords.chooseRole : manageWords.removeTitle(first.name)}
      action={first.action}
      fields={{ clubId: club.id, userId }}
      confirm={first.confirm}
      or={others.map(({ action, confirm }) => ({ action, confirm }))}
    >
      {several ? manageWords.removeOne({ email, club: club.name }) : manageWords.removeOnly[first.role]({ email, club: club.name })}
    </RemoveSheet>
  );
}
