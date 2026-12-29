import { addAccountWords } from "@/words/add-account";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Pager, pageRange } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { Select } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/states";
import { TextLink } from "@/components/ui/text-link";
import { adminHref } from "@/lib/admin-href";
import { apiWithSession } from "@/lib/api/server";
import { pageStart, pagesBeside } from "@/lib/paging";
import { getViewer } from "@/lib/viewer";
import { ClubsCard } from "./clubs-card";
import { AdminNotice } from "./notices";
import { UserRow } from "./user-row";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Admin" };

const SEARCH_REFUSED = { title: "That search didn't work", description: "Search with letters, numbers, spaces and punctuation." };

/** At most the API's `GetUsers.MaxLimit`. */
const USERS_PER_PAGE = 50;

/**
 * Refused here as well as hidden from the nav, and the API refuses each call by
 * role.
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
  const pageAt = (offset?: number): string | undefined =>
    offset === undefined ? undefined : adminHref({ search, club: clubId, all: showAll, offset });
  const inClub = chosenClub ? ` in ${chosenClub.name}` : "";
  const view = { q: search, club: clubId ?? "", all: showAll ? "1" : "", offset: String(start) };

  return (
    <>
      <PageTitle>Admin</PageTitle>

      {searchRefused ? <ErrorState {...SEARCH_REFUSED} /> : <AdminNotice query={query} />}

      <ClubsCard clubs={clubList.clubs} />

      <Card title="Users">
        <p className="mb-3 text-sm text-fg-muted">
          {addAccountWords.help} Admins manage every club, and can do everything on this page. A change takes effect straight away. Removing
          someone deletes their account; their players stay in results as &ldquo;Former player&rdquo;.
        </p>
        <div className="mb-3">
          {/* Keyed by what was asked for: a link to another view empties the form, which would keep what was typed in it. */}
          <UserSearch key={pageAt(0)} search={search} clubId={clubId} clubs={clubList.clubs} />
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
          {users.map((user) => (
            <UserRow key={user.id} user={user} you={user.id === viewer.userId} clubs={clubList.clubs} view={view} />
          ))}
        </ul>
        <div className="mt-4">
          <Pager label="users" previousHref={pageAt(previous)} nextHref={pageAt(next)} />
        </div>
      </Card>
    </>
  );
}

function UserSearch({
  search,
  clubId,
  clubs,
}: {
  search: string;
  clubId: string | undefined;
  clubs: { id: string; name: string }[];
}): ReactNode {
  return (
    <SearchForm
      action="/admin"
      id="user-search"
      label="Find a user"
      hint="Part of an email address or a player's name."
      defaultValue={search}
      maxLength={320}
    >
      {/* One Club is everyone's. */}
      {clubs.length > 1 && (
        <Field id="user-club" label="Club" hint="Its players, those asking to join, and whoever manages it.">
          {(control) => (
            <Select {...control} name="club" defaultValue={clubId ?? ""}>
              <option value="">All clubs</option>
              {clubs.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
    </SearchForm>
  );
}
