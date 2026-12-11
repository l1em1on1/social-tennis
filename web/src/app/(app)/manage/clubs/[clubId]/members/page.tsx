import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LevelRatingButton, LevelRatingSheet } from "@/components/level-rating-sheet";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Pager, pageRange } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { grantLeagueManagerRole, grantSocialManagerRole, removeClubMember, withdrawClubInvite } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { GENDERS, LEVELS, ROLE_NAMES, clubHref, membersHref, membersQuery, membersView, type MembersView } from "@/lib/club";
import { managedClubs } from "@/lib/managed-clubs";
import { pagesBeside } from "@/lib/paging";
import { getViewer } from "@/lib/viewer";
import { MembersNotice } from "./notices";

export const metadata: Metadata = { title: "Members" };

type Schemas = components["schemas"];
type Club = Schemas["ClubSummary"];
type Member = Schemas["ClubMember"];

/** The API allows up to 100. */
const MEMBERS_PER_PAGE = 50;

const SEARCH_REFUSED = { title: "That search didn't work", description: "Search with letters, numbers, spaces and punctuation." };

/** A Club's members and its pre-approved emails, for its managers. */
export default async function MembersPage({ params, searchParams }: PageProps<"/manage/clubs/[clubId]/members">) {
  const [viewer, api, { clubId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!viewer.manages) {
    notFound();
  }
  const club = (await managedClubs()).find(({ id }) => id === clubId);
  if (!club?.canManage) {
    notFound();
  }

  const view = membersView(query);
  const { search, level, gender, offset } = view;
  const [{ data: memberList, response }, { data: inviteList }] = await Promise.all([
    api.GET("/clubs/{clubId}/members", {
      params: { path: { clubId }, query: { q: search || undefined, level, gender, offset, limit: MEMBERS_PER_PAGE } },
    }),
    api.GET("/clubs/{clubId}/invites", { params: { path: { clubId } } }),
  ]);
  // The filters and the offset are in range, so a 400 is the search's: a control character, say.
  const searchRefused = search !== "" && response.status === 400;
  if (!inviteList || (!memberList && !searchRefused)) {
    throw new Error(`GET /clubs/${clubId}/members or /invites failed`);
  }

  return (
    <>
      <div>
        <h1 className="text-4xl leading-none font-black">Members</h1>
        <p className="text-fg-muted">{club.name}</p>
      </div>

      {searchRefused ? <ErrorState {...SEARCH_REFUSED} /> : <MembersNotice query={query} />}

      <Card title="In the club">
        {/* Keyed by what was asked for: "Show everyone" empties the form, which would keep what was typed in it. */}
        <MemberSearch key={membersQuery({ ...view, offset: 0 })} club={club} view={view} />
        {memberList && <MemberResults club={club} view={view} members={memberList.members} total={Number(memberList.page.total)} />}
      </Card>

      {inviteList.invites.length > 0 && <PreApproved clubId={club.id} invites={inviteList.invites} />}

      <ButtonLink href={clubHref(club.id)} variant="ghost" className="md:self-start">
        Back to Manage
      </ButtonLink>
    </>
  );
}

function MemberSearch({ club, view }: { club: Club; view: MembersView }) {
  return (
    <SearchForm
      action={membersHref(club.id)}
      id="member-search"
      label="Find a member"
      hint="Part of their name."
      defaultValue={view.search}
      maxLength={100}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field id="member-level" label="Level">
          {(control) => (
            <Select {...control} name="level" defaultValue={view.level ?? ""}>
              <option value="">Any</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field id="member-gender" label="Plays as">
          {(control) => (
            <Select {...control} name="gender" defaultValue={view.gender ?? ""}>
              <option value="">Any</option>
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

function MemberResults({ club, view, members, total }: { club: Club; view: MembersView; members: Member[]; total: number }) {
  const { previous, next } = pagesBeside({ start: view.offset, total, size: MEMBERS_PER_PAGE });
  const pageAt = (offset?: number) => (offset === undefined ? undefined : membersHref(club.id, { ...view, offset }));
  return (
    <>
      <p role="status" className="mt-4 mb-2 text-sm text-fg-muted">
        {describeResults(view, members.length, total)}
        {asked(view) && (
          <>
            {" "}
            <Link href={membersHref(club.id)} className="underline">
              Show everyone
            </Link>
          </>
        )}
      </p>
      {/* One sheet for them all, which each member's pencil opens. */}
      <LevelRatingSheet view={membersQuery(view)}>
        <ul className="divide-y divide-border">
          {groupByEmail(members).map(([email, held]) => (
            <Login key={email} club={club} email={email} held={held} />
          ))}
        </ul>
      </LevelRatingSheet>
      <div className="mt-4">
        <Pager label="members" previousHref={pageAt(previous)} nextHref={pageAt(next)} />
      </div>
    </>
  );
}

/** What was asked for, as the page says it back: "“ann”, level 3, female". Empty for everyone. */
const asked = ({ search, level, gender }: MembersView) =>
  [search && `“${search}”`, level && `level ${level}`, gender?.toLowerCase()].filter(Boolean).join(", ");

function describeResults(view: MembersView, count: number, total: number): string {
  const matching = asked(view);
  if (count > 0) return `${pageRange(view.offset, count, total)}${matching && ` matching ${matching}`}, by name.`;
  if (total > 0) return "No members on this page.";
  return matching ? `No one matches ${matching}.` : "No members yet.";
}

/** Members by the email of the login holding them, in the order the logins first appear. */
function groupByEmail(members: Member[]): [string, Member[]][] {
  const groups = new Map<string, Member[]>();
  for (const member of members) {
    groups.set(member.email, [...(groups.get(member.email) ?? []), member]);
  }
  return [...groups];
}

/** A login and the Players it holds: a parent and their children sit together. */
function Login({ club, email, held }: { club: Club; email: string; held: Member[] }) {
  const [{ signedIn, roles }] = held;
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
        <RoleSheet club={club} email={email} held={held} />
      </div>
      <ul aria-label={`Players of ${email}`} className="flex flex-col">
        {held.map((member) => (
          <li key={member.playerId} className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate">
              <span className="font-medium">{member.name}</span>
              <span className="text-sm text-fg-muted">
                {" · "}
                {[member.level === null ? null : `Level ${member.level}`, member.gender].filter(Boolean).join(" · ") ||
                  "No level or gender yet"}
              </span>
            </p>
            <LevelRatingButton member={{ ...member, clubId: club.id }} />
            <RemoveSheet club={club} member={member} />
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Makes whoever holds a login a League or Social manager. Nothing for a Club manager, whose role covers both. */
function RoleSheet({ club, email, held }: { club: Club; email: string; held: Member[] }) {
  const [{ userId, roles }] = held;
  if (roles.includes("Manager") || (roles.includes("LeagueManager") && roles.includes("SocialManager"))) return null;
  const ofWhom = (
    <span className="sr-only">
      {" "}
      of {club.name} ({email})
    </span>
  );
  return (
    <Sheet title={`Role for ${held.map((member) => member.name).join(", ")}`} triggerIcon="more" trigger={`Role for ${email}`}>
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
    </Sheet>
  );
}

/** Behind a sheet, so a slip on a name in a list removes no one. */
function RemoveSheet({ club, member }: { club: Club; member: Member }) {
  return (
    <Sheet title={`Remove ${member.name}?`} triggerIcon="trash" triggerTone="danger" trigger={`Remove ${member.name}`}>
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
    </Sheet>
  );
}

function PreApproved({ clubId, invites }: { clubId: string; invites: Schemas["ClubInviteSummary"][] }) {
  return (
    <Card title="Pre-approved, no player yet">
      <ul aria-label="Pre-approved addresses" className="-my-2 divide-y divide-border">
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-2 py-0.5">
            <span className="min-w-0 flex-1 truncate text-sm">{invite.email}</span>
            <form action={withdrawClubInvite}>
              <input type="hidden" name="clubId" value={clubId} />
              <input type="hidden" name="inviteId" value={invite.id} />
              <SubmitIconButton icon="cross" tone="danger" label={`Withdraw pre-approval for ${invite.email}`} />
            </form>
          </li>
        ))}
      </ul>
    </Card>
  );
}
