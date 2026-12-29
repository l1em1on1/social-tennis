import { addAccountWords } from "@/words/add-account";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HiddenFields, type FormFields } from "@/components/ui/hidden-fields";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { addAccountToClub, deleteUser, grantAdmin, makeClubManager, removeClubManager, revokeAdmin } from "@/lib/actions/admin";
import type { components } from "@/lib/api/schema";

type User = components["schemas"]["UserSummary"];
interface Club {
  id: string;
  name: string;
}

interface UserRowProps {
  user: User;
  you: boolean;
  clubs: Club[];
  /** A refused role change or removal comes back to this view and page, with its notice. */
  view: FormFields;
}

/**
 * Who and what they are, and two icons for what can change. From md, the email and the Players sit side by side, like a
 * table's columns.
 */
export function UserRow({ user, you, clubs, view }: UserRowProps): ReactNode {
  const removable = !you && !user.adminBySetting && !user.lastAdmin;
  return (
    <li className="col-span-full grid grid-cols-subgrid items-center py-1.5">
      <div className="min-w-0 md:contents">
        <p className="truncate font-medium">
          <span>{user.email}</span>
          {you && <span className="font-normal text-fg-muted"> (you)</span>}
        </p>
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-sm text-fg-muted">
            {user.players.length > 0 ? user.players.map((player) => player.name).join(", ") : "No player yet"}
          </p>
          {user.admin && <Badge tone="accent">Admin</Badge>}
          {user.clubs.some((held) => held.role === "Manager") && !user.admin && <Badge tone="accent">Manager</Badge>}
          {!user.signedIn && <Badge>Not signed in yet</Badge>}
        </div>
      </div>
      <RolesSheet user={user} clubs={clubs} view={view} />
      {/* Placed by column, so a row without it keeps its place. */}
      {removable && <RemoveUserSheet user={user} view={view} />}
    </li>
  );
}

function RolesSheet({ user, clubs, view }: Omit<UserRowProps, "you">): ReactNode {
  const who = user.players.length > 0 ? user.players.map((player) => player.name).join(", ") : user.email;
  return (
    <Sheet title={addAccountWords.menu(who)} triggerIcon="more" trigger={addAccountWords.menu(user.email)}>
      {clubs.length > 0 && (
        <form action={addAccountToClub} className="flex flex-col gap-3 border-b border-border pb-4">
          <HiddenFields fields={view} />
          <input type="hidden" name="email" value={user.email} />
          <Field id={`join-club-${user.id}`} label={addAccountWords.club} hint={addAccountWords.confirm(user.email)}>
            {(control) => (
              <Select {...control} name="clubId" required defaultValue="">
                <option value="" disabled>
                  {addAccountWords.choose}
                </option>
                {clubs.map((club) => (
                  <option key={club.id} value={club.id}>
                    {club.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" fullWidth pendingLabel={addAccountWords.adding}>
            {addAccountWords.add}
          </SubmitButton>
        </form>
      )}
      <p className="text-fg-muted">
        A club&apos;s managers approve who joins it and run its leagues. An Admin manages every club, can create clubs, and can change
        anyone&apos;s roles, including yours.
      </p>
      <ClubManagerForms user={user} who={who} clubs={clubs} />
      <AdminForm user={user} who={who} view={view} />
    </Sheet>
  );
}

function AdminForm({ user, who, view }: { user: User; who: string; view: FormFields }): ReactNode {
  if (user.adminBySetting) {
    return (
      <p className="text-sm text-fg-muted">An Admin in the app&apos;s configuration. That can only be changed where the app is deployed.</p>
    );
  }
  if (!user.admin) {
    return (
      <form action={grantAdmin}>
        <input type="hidden" name="userId" value={user.id} />
        <SubmitButton fullWidth pendingLabel="Saving…">
          Make admin<span className="sr-only"> of {who}</span>
        </SubmitButton>
      </form>
    );
  }
  if (user.lastAdmin) {
    return (
      <>
        <Button variant="secondary" fullWidth disabled aria-describedby={`last-admin-${user.id}`}>
          Remove admin
        </Button>
        <p id={`last-admin-${user.id}`} className="text-sm text-fg-muted">
          The only Admin. Make someone else an Admin first.
        </p>
      </>
    );
  }
  return (
    <form action={revokeAdmin}>
      <input type="hidden" name="userId" value={user.id} />
      <HiddenFields fields={view} />
      <SubmitButton variant="secondary" fullWidth pendingLabel="Removing…">
        Remove admin<span className="sr-only"> from {who}</span>
      </SubmitButton>
    </form>
  );
}

function RemoveUserSheet({ user, view }: { user: User; view: FormFields }): ReactNode {
  return (
    <Sheet title={`Remove ${user.email}?`} triggerIcon="trash" triggerTone="danger" trigger={`Remove ${user.email}`}>
      <p className="text-fg-muted">
        Their players show as &ldquo;Former player&rdquo; in results, so nobody else&apos;s scores change. They leave their clubs, and their
        sign-in ends. They can sign up again with this email, as a new account. This can&apos;t be undone.
      </p>
      <form action={deleteUser}>
        <input type="hidden" name="userId" value={user.id} />
        <HiddenFields fields={view} />
        <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
          Remove user
        </SubmitButton>
      </form>
    </Sheet>
  );
}

/**
 * An Admin manages every Club anyway, so for them only the roles they hold are
 * listed.
 */
function ClubManagerForms({ user, who, clubs }: { user: User; who: string; clubs: Club[] }): ReactNode {
  if (clubs.length === 0) {
    return <p className="text-sm text-fg-muted">Create a club first, then you can make someone its manager.</p>;
  }
  // A League manager isn't a manager of the Club.
  const manages = (club: { id: string }): boolean => user.clubs.some((held) => held.clubId === club.id && held.role === "Manager");
  const listed = clubs.filter((club) => !user.admin || manages(club));
  if (listed.length === 0) return null;
  return (
    <ul className="-my-2 divide-y divide-border">
      {listed.map((club) => (
        <li key={club.id} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0 break-words">{club.name}</span>
          <form action={manages(club) ? removeClubManager : makeClubManager} className="shrink-0">
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="clubId" value={club.id} />
            {/* The spoken name starts with the visible text (WCAG 2.5.3), then says which Club and who. */}
            <SubmitButton variant="secondary" pendingLabel="Saving…">
              {manages(club) ? (
                <>
                  Remove
                  <span className="sr-only">
                    {" "}
                    as manager of {club.name} ({who})
                  </span>
                </>
              ) : (
                <>
                  Make manager
                  <span className="sr-only">
                    {" "}
                    of {club.name} ({who})
                  </span>
                </>
              )}
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
