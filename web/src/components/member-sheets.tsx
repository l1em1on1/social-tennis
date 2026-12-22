"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useScripted } from "@/components/use-scripted";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDetails, SheetDialog, useSheetFor } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { grantLeagueManagerRole, grantSocialManagerRole, removeClubMember } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];
type Club = Pick<Schemas["ClubSummary"], "id" | "name">;
type Member = Pick<Schemas["ClubMember"], "playerId" | "name">;
/** A login, the roles it holds and the names of the Players it holds, for the role sheet. */
type Login = Pick<Schemas["ClubMember"], "email" | "userId" | "roles"> & { names: string[] };

const Open = createContext<{
  view: string;
  edit?: string;
  club: Club;
  role: (login: Login) => void;
  remove: (member: Member) => void;
} | null>(null);

/**
 * The role sheet and the remove sheet for a page of a Club's members, which each row's `RoleButton` and `RemoveButton`
 * open with theirs: one of each for the page, as `LevelSheet` is.
 */
export function MemberSheets({ club, children, view, edit }: { view: string; edit?: string; club: Club; children: ReactNode }) {
  const role = useSheetFor<Login>();
  const remove = useSheetFor<Member>();
  return (
    <Open.Provider value={{ club, view, edit, role: role.open, remove: remove.open }}>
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

/** Render only the requested form in the initial HTML. Keep the member search and page on navigation. */
export function MemberAction({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const sheet = useContext(Open);
  if (sheet?.edit === id)
    return (
      <SheetDetails open trigger={label}>
        {children}
      </SheetDetails>
    );
  const params = new URLSearchParams(sheet?.view);
  params.set("edit", id);
  return (
    <a className="inline-block min-h-11 p-2 wrap-anywhere underline" href={`?${params}`}>
      {label}
    </a>
  );
}

/** Opens the role sheet for a login. None for a Club manager, whose role covers both, or for someone who has both. */
export function RoleButton({ login }: { login: Login }) {
  const open = useContext(Open);
  const scripted = useScripted();
  const { roles } = login;
  if (roles.includes("Manager") || (roles.includes("LeagueManager") && roles.includes("SocialManager"))) return null;
  if (!scripted && open)
    return (
      <MemberAction id={`role-${login.userId}`} label={`Role for ${login.email}`}>
        <RoleForms club={open.club} login={login} />
      </MemberAction>
    );
  return <IconButton icon="more" label={`Role for ${login.email}`} aria-haspopup="dialog" onClick={() => open?.role(login)} />;
}

/** Opens the remove sheet for a member: behind a sheet, so a slip on a name in a list removes no one. */
export function RemoveButton({ member }: { member: Member }) {
  const open = useContext(Open);
  if (!useScripted() && open)
    return (
      <MemberAction id={`remove-${member.playerId}`} label={`Remove ${member.name}`}>
        <RemoveForm club={open.club} member={member} />
      </MemberAction>
    );
  return (
    <IconButton icon="trash" tone="danger" label={`Remove ${member.name}`} aria-haspopup="dialog" onClick={() => open?.remove(member)} />
  );
}

/** Makes whoever holds a login a League or Social manager, whichever they aren't yet. */
function RoleForms({ club, login: { email, userId, roles } }: { club: Club; login: Login }) {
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
        socials. Neither manages the club or its members.
      </p>
      {!roles.includes("LeagueManager") && (
        <form action={grantLeagueManagerRole}>
          <input type="hidden" name="clubId" value={club.id} />
          <input type="hidden" name="userId" value={userId} />
          <SubmitButton fullWidth pendingLabel="Saving…">
            Make league manager{ofWhom}
          </SubmitButton>
        </form>
      )}
      {!roles.includes("SocialManager") && (
        <form action={grantSocialManagerRole}>
          <input type="hidden" name="clubId" value={club.id} />
          <input type="hidden" name="userId" value={userId} />
          <SubmitButton variant="secondary" fullWidth pendingLabel="Saving…">
            Make social manager{ofWhom}
          </SubmitButton>
        </form>
      )}
    </>
  );
}

function RemoveForm({ club, member }: { club: Club; member: Member }) {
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
