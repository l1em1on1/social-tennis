import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClubNameForm } from "@/components/club-name-form";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Pager, pageRange } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextLink } from "@/components/ui/text-link";
import { deleteUser, grantAdmin, makeClubManager, removeClubManager, revokeAdmin } from "@/lib/actions/admin";
import { adminHref, pastResultsHref } from "@/lib/admin-href";
import { apiWithSession } from "@/lib/api/server";
import { pageStart, pagesBeside } from "@/lib/paging";
import { getViewer } from "@/lib/viewer";
import { AdminRefusal } from "./notices";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Admin" };

/** A search the API won't run: the page's own read, not a write. */
const SEARCH_REFUSED = { title: "That search didn't work", description: "Search with letters, numbers, spaces and punctuation." };

/**
 * One line per Club: make the User its manager, or take that back. An
 * Admin manages every Club anyway, so for them only the roles they hold are listed.
 */
function ClubManagerForms({
  user,
  who,
  clubs,
}: {
  user: { id: string; admin: boolean; clubs: { clubId: string; role: string }[] };
  who: string;
  clubs: { id: string; name: string }[];
}): ReactNode {
  if (clubs.length === 0) {
    return <p className="text-sm text-fg-muted">Create a club first, then you can make someone its manager.</p>;
  }
  /** Whether they manage this Club. A League manager doesn't. */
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

/** The API allows up to 100. */
const USERS_PER_PAGE = 50;

/**
 * Clubs and roles: an Admin creates and renames Clubs, makes Users managers of
 * Clubs or Admins, and removes Users. Admins only — refused here as well as
 * hidden from the nav, and the API refuses each call by role. Users come a page
 * at a time: those who haven't signed in yet and those who manage, with the other
 * members behind "Show all". A search by email or Player name, or by Club once
 * there are two, looks across everyone.
 */
export default async function AdminPage({ searchParams }: PageProps<"/admin">): Promise<ReactNode> {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { q, club, all, offset } = query;
  if (!viewer.admin) {
    notFound();
  }
  const search = typeof q === "string" ? q.trim() : "";
  const start = pageStart(offset);

  // The Clubs first: only a Club that is listed filters, so what the page says of the filter is what the API was asked.
  const { data: clubList } = await api.GET("/clubs");
  // An id in any case, as a link may have it.
  const chosenClub = typeof club === "string" ? clubList?.clubs.find((candidate) => candidate.id === club.toLowerCase()) : undefined;
  const clubId = chosenClub?.id;
  const narrowed = search !== "" || clubId !== undefined;
  const showAll = all === "1";
  const { data: userList, response: usersResponse } = await api.GET("/users", {
    params: { query: { q: search || undefined, clubId, includeMembers: narrowed || showAll, offset: start, limit: USERS_PER_PAGE } },
  });
  // A 400 is a search the API won't run (a control character, say): say so, list no one.
  // The offset is kept in range above, so without a search a 400 is a fault, not a refusal.
  const searchRefused = search !== "" && usersResponse.status === 400;
  if (!clubList || (!userList && !searchRefused)) {
    throw new Error("The Admin page's data didn't load");
  }
  const users = userList?.users ?? [];
  const total = userList?.page.total ?? 0;
  const { previous, next } = pagesBeside({ start, total, size: USERS_PER_PAGE });
  /** The address of the page of people starting here, with the same search and filters; none past either end. */
  const pageAt = (offset?: number): string | undefined =>
    offset === undefined ? undefined : adminHref({ search, club: clubId, all: showAll, offset });
  const inClub = chosenClub ? ` in ${chosenClub.name}` : "";
  // A refused role change or removal comes back to this view and page, with its notice.
  const keepView = (
    <>
      <input type="hidden" name="q" value={search} />
      <input type="hidden" name="club" value={clubId ?? ""} />
      <input type="hidden" name="all" value={showAll ? "1" : ""} />
      <input type="hidden" name="offset" value={start} />
    </>
  );

  return (
    <>
      <PageTitle>Admin</PageTitle>

      {searchRefused ? <ErrorState {...SEARCH_REFUSED} /> : <AdminRefusal query={query} />}

      <Card title="Clubs">
        {clubList.clubs.length === 0 ? (
          <EmptyState title="No clubs yet" description="Create the club so players can ask to join it." />
        ) : (
          <ul className="-my-2 divide-y divide-border">
            {clubList.clubs.map((club) => (
              // Keyed by the name too: a rename remounts the row, so its sheet starts closed with the new name.
              // On a phone the name has its own line, so two buttons beside it don't squeeze it.
              <li key={`${club.id}:${club.name}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3 sm:py-2">
                <span className="min-w-0 flex-1 font-medium break-words">{club.name}</span>
                <div className="flex shrink-0 gap-2">
                  <ButtonLink href={pastResultsHref(club.id)} variant="secondary">
                    Past results<span className="sr-only"> of {club.name}</span>
                  </ButtonLink>
                  <Sheet
                    title={`Rename ${club.name}`}
                    trigger={
                      <>
                        Rename<span className="sr-only"> {club.name}</span>
                      </>
                    }
                  >
                    <ClubNameForm id={`club-name-${club.id}`} submitLabel="Save name" club={club} />
                  </Sheet>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Keyed by the count: creating a Club remounts the sheet, so it starts empty next time. */}
        <div className="mt-4" key={clubList.clubs.length}>
          <Sheet title="Create a club" trigger="Create a club">
            <ClubNameForm id="new-club-name" submitLabel="Create club" />
          </Sheet>
        </div>
      </Card>

      <Card title="Users">
        <p className="mb-3 text-sm text-fg-muted">
          A club&apos;s managers approve who joins it and run its leagues. Admins manage every club, and can do everything on this page. A
          change takes effect straight away. Removing someone deletes their account; their players stay in results as &ldquo;Former
          player&rdquo;.
        </p>
        <div className="mb-3">
          {/* Keyed by what was asked for: a link to another view empties the form, which would keep what was typed in it. */}
          <SearchForm
            key={pageAt(0)}
            action="/admin"
            id="user-search"
            label="Find a user"
            hint="Part of an email address or a player's name."
            defaultValue={search}
            maxLength={320}
          >
            {/* One Club is everyone's. */}
            {clubList.clubs.length > 1 && (
              <Field id="user-club" label="Club" hint="Its players, those asking to join, and whoever manages it.">
                {(control) => (
                  <Select {...control} name="club" defaultValue={clubId ?? ""}>
                    <option value="">All clubs</option>
                    {clubList.clubs.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </SearchForm>
        </div>
        <p role="status" className="text-sm text-fg-muted">
          {users.length > 0
            ? `${pageRange(start, users.length, total)}${search ? ` matching “${search}”` : ""}${inClub}.${narrowed || showAll ? "" : " Those who haven’t signed in yet, then managers and admins."}`
            : total > 0
              ? "No users on this page."
              : search
                ? `No one matches “${search}”${inClub}.`
                : inClub
                  ? `No users${inClub}.`
                  : "No users yet."}
        </p>
        <div className="mb-2 flex">
          <TextLink href={narrowed || showAll ? "/admin" : adminHref({ all: true })}>
            {narrowed ? "Clear search" : showAll ? "Hide members" : "Show all"}
          </TextLink>
        </div>
        {/* The rows share the list's columns (subgrid), so names and icons line up whatever each row holds. */}
        <ul className="-my-1 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2 divide-y divide-border md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
          {users.map((user) => {
            const you = user.id === viewer.userId;
            const who = user.players.length > 0 ? user.players.map((player) => player.name).join(", ") : user.email;
            const removable = !you && !user.adminBySetting && !user.lastAdmin;
            return (
              // One row per User: who and what they are, and two icons for what can change. From md,
              // the email and the Players sit side by side, like a table's columns.
              <li key={user.id} className="col-span-full grid grid-cols-subgrid items-center py-1.5">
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
                <Sheet title={`Roles for ${who}`} triggerIcon="more" trigger={`Roles for ${user.email}`}>
                  <p className="text-fg-muted">
                    A club&apos;s managers approve who joins it and run its leagues. An Admin manages every club, can create clubs, and can
                    change anyone&apos;s roles, including yours.
                  </p>
                  <ClubManagerForms user={user} who={who} clubs={clubList.clubs} />
                  {user.adminBySetting ? (
                    <p className="text-sm text-fg-muted">
                      An Admin in the app&apos;s configuration. That can only be changed where the app is deployed.
                    </p>
                  ) : user.admin ? (
                    user.lastAdmin ? (
                      <>
                        <Button variant="secondary" fullWidth disabled aria-describedby={`last-admin-${user.id}`}>
                          Remove admin
                        </Button>
                        <p id={`last-admin-${user.id}`} className="text-sm text-fg-muted">
                          The only Admin. Make someone else an Admin first.
                        </p>
                      </>
                    ) : (
                      <form action={revokeAdmin}>
                        <input type="hidden" name="userId" value={user.id} />
                        {keepView}
                        <SubmitButton variant="secondary" fullWidth pendingLabel="Removing…">
                          Remove admin<span className="sr-only"> from {who}</span>
                        </SubmitButton>
                      </form>
                    )
                  ) : (
                    <form action={grantAdmin}>
                      <input type="hidden" name="userId" value={user.id} />
                      <SubmitButton fullWidth pendingLabel="Saving…">
                        Make admin<span className="sr-only"> of {who}</span>
                      </SubmitButton>
                    </form>
                  )}
                </Sheet>
                {/* Placed by column, so a row without it keeps its place. */}
                {removable && (
                  <Sheet title={`Remove ${user.email}?`} triggerIcon="trash" triggerTone="danger" trigger={`Remove ${user.email}`}>
                    <p className="text-fg-muted">
                      Their players show as &ldquo;Former player&rdquo; in results, so nobody else&apos;s scores change. They leave their
                      clubs, and their sign-in ends. They can sign up again with this email, as a new account. This can&apos;t be undone.
                    </p>
                    <form action={deleteUser}>
                      <input type="hidden" name="userId" value={user.id} />
                      {keepView}
                      <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
                        Remove user
                      </SubmitButton>
                    </form>
                  </Sheet>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-4">
          <Pager label="users" previousHref={pageAt(previous)} nextHref={pageAt(next)} />
        </div>
      </Card>
    </>
  );
}
