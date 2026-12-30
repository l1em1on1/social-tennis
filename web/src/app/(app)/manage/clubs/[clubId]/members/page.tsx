import { ROLE_NAMES } from "@/words/club-roles";
import { addAccountWords } from "@/words/add-account";
import { TextLink } from "@/components/ui/text-link";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LevelButton, LevelSheet } from "@/components/level-sheet";
import { MemberSheets, RemoveButton, RoleButton } from "@/components/member-sheets";
import { guestWords } from "@/words/guest-results";
import { guestNotices, historyHref } from "@/lib/guest-results";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Pager, pageRange } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { Select } from "@/components/ui/select";
import { DoneState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { claimUnclaimedPlayer, withdrawClubInvite } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { GENDERS, LEVELS, PRE_APPROVED, clubHref, membersHref, membersQuery, membersView, type MembersView } from "@/lib/club";
import { isId } from "@/lib/ids";
import { managedClubs } from "@/lib/managed-clubs";
import { pagesBeside } from "@/lib/paging";
import { getViewer } from "@/lib/viewer";
import { memberSearchWords as words } from "@/words/member-search";
import { MembersNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Members" };

type Schemas = components["schemas"];
type Club = Schemas["ClubSummary"];
type Member = Schemas["ClubMember"];

/** At most the API's `GetClubMembers.MaxLimit`. */
const MEMBERS_PER_PAGE = 50;

const SEARCH_REFUSED = { title: "That search didn't work", description: "Search with letters, numbers, spaces and punctuation." };

export default async function MembersPage({ params, searchParams }: PageProps<"/manage/clubs/[clubId]/members">): Promise<ReactNode> {
  const [api, { clubId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(clubId)) {
    notFound();
  }
  const guestNotice = guestNotices.read(query);
  const view = membersView(query);
  const { search, level, gender, offset } = view;
  // Read before the viewer and their Clubs say whether to show them: the API refuses them to anyone they aren't for.
  const [viewer, clubs, { data: memberList, response }, { data: inviteList }, { data: unclaimedList }] = await Promise.all([
    getViewer(),
    managedClubs(),
    api.GET("/clubs/{clubId}/members", {
      params: {
        path: { clubId },
        query: { q: search || undefined, ...(level === "none" ? { noLevel: true } : { level }), gender, offset, limit: MEMBERS_PER_PAGE },
      },
    }),
    api.GET("/clubs/{clubId}/invites", { params: { path: { clubId } } }),
    api.GET("/clubs/{clubId}/unclaimed-players", { params: { path: { clubId } } }),
  ]);
  if (!viewer.manages) {
    notFound();
  }
  const club = clubs.find(({ id }) => id === clubId);
  if (!club?.canManage) {
    notFound();
  }

  // The filters and the offset are in range, so a 400 is the search's: a control character, say.
  const searchRefused = search !== "" && response.status === 400;
  if (!inviteList || !unclaimedList || (!memberList && !searchRefused)) {
    throw new Error(`GET /clubs/${clubId}/members, /invites or /unclaimed-players failed`);
  }

  return (
    <>
      <BackLink href={clubHref(club.id)}>Back to Manage</BackLink>
      <div>
        <PageTitle>Members</PageTitle>
        <p className="text-fg-muted">{club.name}</p>
        <TextLink href={`${clubHref(club.id)}#add`}>{addAccountWords.shortcut}</TextLink>
      </div>

      {searchRefused ? <ErrorState {...SEARCH_REFUSED} /> : <MembersNotice query={query} />}

      {guestNotice?.kind === "refused" && <ErrorState {...guestNotice.words} />}
      {guestNotice?.kind === "done" && <DoneState tone="success">{guestNotice.words}</DoneState>}
      <Card title="In the club">
        {/* Keyed by what was asked for: "Show everyone" empties the form, which would keep what was typed in it. */}
        <MemberSearch key={membersQuery({ ...view, offset: 0 })} club={club} view={view} />
        {memberList && <MemberResults club={club} view={view} members={memberList.members} total={memberList.page.total} />}
      </Card>

      {!!memberList?.formerGuestPlayers?.length && (
        <Card title={guestWords.former}>
          {memberList.formerGuestPlayers.map(({ playerId, name }) => (
            <Link
              key={playerId}
              prefetch={false}
              className="flex min-h-11 items-center wrap-anywhere text-accent underline"
              href={historyHref(clubId, playerId) + "?linked=1"}
            >
              {guestWords.open(name)}
            </Link>
          ))}
        </Card>
      )}
      {unclaimedList.players.length > 0 && <FromPastResults clubId={club.id} players={unclaimedList.players} />}

      {inviteList.invites.length > 0 && <PreApproved clubId={club.id} invites={inviteList.invites} />}
    </>
  );
}

function MemberSearch({ club, view }: { club: Club; view: MembersView }): ReactNode {
  return (
    <SearchForm
      action={membersHref(club.id)}
      id="member-search"
      label={words.name}
      hint={words.hint}
      defaultValue={view.search}
      maxLength={100}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field id="member-level" label={words.level}>
          {(control) => (
            <Select {...control} name="level" defaultValue={view.level ?? ""}>
              <option value="">{words.any}</option>
              <option value="none">{words.noLevel}</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="member-gender" label={words.gender}>
          {(control) => (
            <Select {...control} name="gender" defaultValue={view.gender ?? ""}>
              <option value="">{words.any}</option>
              {GENDERS.map((gender) => (
                <option key={gender} value={gender}>
                  {gender}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </SearchForm>
  );
}

function MemberResults({ club, view, members, total }: { club: Club; view: MembersView; members: Member[]; total: number }): ReactNode {
  const { previous, next } = pagesBeside({ start: view.offset, total, size: MEMBERS_PER_PAGE });
  const pageAt = (offset?: number): string | undefined => (offset === undefined ? undefined : membersHref(club.id, { ...view, offset }));
  return (
    <>
      <p role="status" className="mt-4 mb-2 text-sm text-fg-muted">
        {describeResults(view, members.length, total)}
        {asked(view) && (
          <>
            {" "}
            <Link href={membersHref(club.id)} className="underline">
              {words.clear}
            </Link>
          </>
        )}
      </p>
      {/* One sheet of each kind for them all, which each member's buttons open. */}
      <LevelSheet view={membersQuery(view)}>
        <MemberSheets club={{ id: club.id, name: club.name }}>
          <ul className="divide-y divide-border">
            {groupByEmail(members).map(([email, held]) => (
              <Login key={email} clubId={club.id} email={email} held={held} />
            ))}
          </ul>
        </MemberSheets>
      </LevelSheet>
      <div className="mt-4">
        <Pager label="members" previousHref={pageAt(previous)} nextHref={pageAt(next)} />
      </div>
    </>
  );
}

const asked = ({ search, level, gender }: MembersView): string =>
  [search && `“${search}”`, level && words.levelFilter(level), gender?.toLowerCase()].filter(Boolean).join(", ");

function describeResults(view: MembersView, count: number, total: number): string {
  const matching = asked(view);
  if (count > 0) return `${pageRange(view.offset, count, total)}${matching && ` matching ${matching}`}, by name.`;
  if (total > 0) return "No members on this page.";
  return matching ? `No one matches ${matching}.` : "No members yet.";
}

/** In the order the logins first appear. */
function groupByEmail(members: Member[]): [string, Member[]][] {
  const groups = new Map<string, Member[]>();
  for (const member of members) {
    groups.set(member.email, [...(groups.get(member.email) ?? []), member]);
  }
  return [...groups];
}

function Login({ clubId, email, held }: { clubId: string; email: string; held: Member[] }): ReactNode {
  const [{ userId, signedIn, roles }] = held;
  return (
    <li className="flex flex-col py-2">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">{email}</p>
        {/* Up to three badges don't fit in a row beside an email on a phone: they stack, at the right. */}
        {(!signedIn || roles.length > 0) && (
          <div className="flex min-w-0 flex-wrap justify-end gap-1">
            {!signedIn && <Badge>Not signed in yet</Badge>}
            {roles.map((role) => (
              <Badge key={role} tone={role === "Manager" ? "accent" : undefined}>
                {ROLE_NAMES[role]}
              </Badge>
            ))}
          </div>
        )}
        <RoleButton login={{ email, userId, roles, names: held.map((member) => member.name) }} />
      </div>
      <ul aria-label={`Players of ${email}`} className="flex flex-col">
        {held.map((member) => (
          <li key={member.playerId} className="flex items-center gap-2">
            <p className="min-w-0 flex-1 break-words">
              <span className="font-medium">{member.name}</span>
              <span className="text-sm text-fg-muted">
                {" · "}
                {[member.level === null ? null : `Level ${member.level}`, member.gender].filter(Boolean).join(" · ") ||
                  "No level or gender yet"}
              </span>
              <Link
                prefetch={false}
                className="flex min-h-11 w-fit items-center text-sm text-accent underline"
                href={historyHref(clubId, member.playerId)}
                aria-label={guestWords.open(member.name)}
              >
                {guestWords.title}
              </Link>
            </p>
            <LevelButton member={{ ...member, clubId }} />
            <RemoveButton member={member} />
          </li>
        ))}
      </ul>
    </li>
  );
}

/** For its managers alone. */
function FromPastResults({ clubId, players }: { clubId: string; players: Schemas["UnclaimedPlayer"][] }): ReactNode {
  return (
    <Card title="From past results, not given to anyone yet">
      <p className="mb-3 text-sm text-fg-muted">
        Players in the club&apos;s earlier results who weren&apos;t members. They count in the ratings, but can&apos;t join a league or a
        social until you give them to the person, with the address they&apos;ll sign in with.
      </p>
      <ul aria-label="Players from past results" className="-my-2 divide-y divide-border">
        {players.map((player) => (
          <li key={player.playerId} className="flex flex-col gap-2 py-3">
            <p>
              <span className="font-medium">{player.name}</span>
              <span className="text-sm text-fg-muted">
                {" · "}
                {[
                  player.level === null ? "No level" : `Level ${player.level}`,
                  player.workedOutRating === null ? null : `Rating ${player.workedOutRating}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </p>
            <form action={claimUnclaimedPlayer} className="flex flex-col gap-2 md:flex-row md:items-end">
              <input type="hidden" name="clubId" value={clubId} />
              <input type="hidden" name="playerId" value={player.playerId} />
              <input type="hidden" name="name" value={player.name} />
              <div className="md:flex-1">
                <Field id={`claim-${player.playerId}`} label={`${player.name}'s email`}>
                  {(control) => <Input {...control} type="email" name="email" required autoComplete="off" />}
                </Field>
              </div>
              <SubmitButton variant="secondary" pendingLabel="Giving…">
                Give to them
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PreApproved({ clubId, invites }: { clubId: string; invites: Schemas["ClubInviteSummary"][] }): ReactNode {
  return (
    <Card title="Pre-approved, no player yet" id={PRE_APPROVED} className="scroll-mt-28">
      <ul aria-label="Pre-approved addresses" className="-my-2 divide-y divide-border">
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-2 py-0.5">
            <span className="min-w-0 flex-1 truncate text-sm">{invite.email}</span>
            <form action={withdrawClubInvite}>
              <input type="hidden" name="clubId" value={clubId} />
              <input type="hidden" name="inviteId" value={invite.id} />
              <SubmitIconButton icon="leave" tone="danger" word="Withdraw" label={`Withdraw pre-approval for ${invite.email}`} />
            </form>
          </li>
        ))}
      </ul>
    </Card>
  );
}
