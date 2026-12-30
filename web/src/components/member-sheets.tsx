"use client";

import { createContext, useContext, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog, useSheetFor } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { grantCoachingManagerRole, grantLeagueManagerRole, grantSocialManagerRole, removeClubMember } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { ROLE_NAMES } from "@/words/club-roles";

type Schemas = components["schemas"];
type Club = Pick<Schemas["ClubSummary"], "id" | "name">;
type Member = Pick<Schemas["ClubMember"], "playerId" | "name">;
type Login = Pick<Schemas["ClubMember"], "email" | "userId" | "roles"> & { names: string[] };

const GRANTS = [
  { role: "LeagueManager", grant: grantLeagueManagerRole },
  { role: "SocialManager", grant: grantSocialManagerRole },
  { role: "CoachingManager", grant: grantCoachingManagerRole },
] as const;

const Open = createContext<{ role: (login: Login) => void; remove: (member: Member) => void } | null>(null);

/** One of each for the page, as `LevelSheet` is. */
export function MemberSheets({ club, children }: { club: Club; children: ReactNode }): ReactNode {
  const role = useSheetFor<Login>();
  const remove = useSheetFor<Member>();
  return (
    <Open.Provider value={{ role: role.open, remove: remove.open }}>
      {children}
      <SheetDialog dialogRef={role.dialogRef} title={role.chosen ? `Role for ${role.chosen.names.join(", ")}` : "Role"}>
        {/* Each keyed by whom it's for, so one person's forms never carry over to the next. */}
        {role.chosen && <RoleForms key={role.chosen.userId} club={club} login={role.chosen} />}
      </SheetDialog>
      <SheetDialog dialogRef={remove.dialogRef} title={remove.chosen ? `Remove ${remove.chosen.name}?` : "Remove"}>
        {remove.chosen && <RemoveForm key={remove.chosen.playerId} club={club} member={remove.chosen} />}
      </SheetDialog>
    </Open.Provider>
  );
}

/**
 * None for a Club manager, whose role covers them all, or for someone who has them all.
 */
export function RoleButton({ login }: { login: Login }): ReactNode {
  const open = useContext(Open);
  const { roles } = login;
  if (roles.includes("Manager") || GRANTS.every(({ role }) => roles.includes(role))) return null;
  return <IconButton icon="more" word="Role" label={`Role for ${login.email}`} aria-haspopup="dialog" onClick={() => open?.role(login)} />;
}

/** Behind a sheet, so a slip on a name in a list removes no one. */
export function RemoveButton({ member }: { member: Member }): ReactNode {
  const open = useContext(Open);
  return (
    <IconButton
      icon="trash"
      tone="danger"
      word="Remove"
      label={`Remove ${member.name}`}
      aria-haspopup="dialog"
      onClick={() => open?.remove(member)}
    />
  );
}

function RoleForms({ club, login: { email, userId, roles } }: { club: Club; login: Login }): ReactNode {
  const ofWhom = (
    <span className="sr-only">
      {" "}
      of {club.name} ({email})
    </span>
  );
  return (
    <>
      <p className="text-fg-muted">
        A league manager creates leagues at {club.name}, and runs those they create or are given. A social manager does the same for its
        socials. A coaching manager looks after its coaching. None of them manages the club or its members.
      </p>
      {GRANTS.filter(({ role }) => !roles.includes(role)).map(({ role, grant }, index) => (
        <form key={role} action={grant}>
          <input type="hidden" name="clubId" value={club.id} />
          <input type="hidden" name="userId" value={userId} />
          <SubmitButton variant={index === 0 ? "primary" : "secondary"} fullWidth pendingLabel="Saving…">
            Make {ROLE_NAMES[role].toLowerCase()}
            {ofWhom}
          </SubmitButton>
        </form>
      ))}
    </>
  );
}

function RemoveForm({ club, member }: { club: Club; member: Member }): ReactNode {
  return (
    <>
      <p className="text-fg-muted">
        {member.name} won&apos;t be a member of {club.name} any more. They can ask to join again.
      </p>
      <form action={removeClubMember}>
        <input type="hidden" name="clubId" value={club.id} />
        <input type="hidden" name="playerId" value={member.playerId} />
        <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
          Remove from club
        </SubmitButton>
      </form>
    </>
  );
}
