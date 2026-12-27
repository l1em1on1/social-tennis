import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClubCoaching } from "@/components/club-coaching";
import { ClubCourts } from "@/components/club-courts";
import { ClubLeagues } from "@/components/club-leagues";
import { ClubPlayersGone } from "@/components/club-players-gone";
import { ClubRatingSwitch } from "@/components/club-rating-switch";
import { ClubSocials } from "@/components/club-socials";
import { CopyField } from "@/components/copy-field";
import { JoinLinkSwitch } from "@/components/join-link-switch";
import { RememberClub } from "@/components/remember-club";
import { ResetJoinLink } from "@/components/reset-join-link";
import { ActionRow } from "@/components/ui/action-row";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { LinkPending } from "@/components/ui/link-pending";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Approve, Decline, RequestRow } from "@/components/ui/request-row";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addToClub,
  approveClubMember,
  removeClubMember,
  removeCoachingManagerRole,
  removeLeagueManagerRole,
  removeSocialManagerRole,
} from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { PRE_APPROVED, ROLE_NAMES, clubHref, membersHref } from "@/lib/club";
import { cx } from "@/lib/cx";
import { joinPath } from "@/lib/join";
import { managedClubs } from "@/lib/managed-clubs";
import { publicUrl } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { ClubNotice, CompetitionNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { TextLink } from "@/components/ui/text-link";
import { Section } from "@/components/ui/section";

export const metadata: Metadata = { title: "Manage" };

type Schemas = components["schemas"];
type Club = Schemas["ClubSummary"];

/**
 * Hidden from the nav for anyone else, and refused here too, since a URL can be
 * typed. The API is the real gate: it refuses each call by role.
 */
export default async function ClubPage({ params, searchParams }: PageProps<"/manage/clubs/[clubId]">): Promise<ReactNode> {
  const [viewer, clubs, { clubId }, query] = await Promise.all([getViewer(), managedClubs(), params, searchParams]);
  if (!viewer.manages) {
    notFound();
  }
  const club = clubs.find(({ id }) => id === clubId);
  if (!club) {
    notFound();
  }

  return (
    <>
      <PageTitle>Manage</PageTitle>

      {clubs.length > 1 && (
        <>
          <OtherClubs clubs={clubs.filter((other) => other !== club)} />
          <RememberClub clubId={club.id} />
        </>
      )}

      <ClubNotice query={query} />
      {viewer.admin && <CompetitionNotice query={query} clubId={clubId} />}

      <Card title={club.name}>{club.canManage ? <ClubForItsManagers club={club} /> : <ClubForItsHelpers club={club} />}</Card>
    </>
  );
}

function OtherClubs({ clubs }: { clubs: Club[] }): ReactNode {
  return (
    <nav aria-label="Your other clubs" className="flex flex-wrap items-center gap-x-4">
      <span className="text-fg-muted">Your other clubs:</span>
      {clubs.map((club) => (
        <TextLink key={club.id} href={clubHref(club.id)}>
          {club.name}
        </TextLink>
      ))}
    </nav>
  );
}

async function ClubForItsManagers({ club }: { club: Club }): Promise<ReactNode> {
  const api = await apiWithSession();
  const params = { params: { path: { clubId: club.id } } };
  const [{ data: people }, { data: leagueList }, { data: socialList }, { data: courtList }, { data: joinLink }] = await Promise.all([
    api.GET("/clubs/{clubId}", params),
    api.GET("/clubs/{clubId}/leagues", params),
    api.GET("/clubs/{clubId}/socials", params),
    api.GET("/clubs/{clubId}/courts", params),
    api.GET("/clubs/{clubId}/join-link", params),
  ]);
  if (!people || !leagueList || !socialList || !courtList || !joinLink) {
    throw new Error(`GET /clubs/${club.id}, or its /leagues, /socials, /courts or /join-link, failed`);
  }

  return (
    <div className="flex flex-col gap-5">
      <ClubNumbers clubId={club.id} people={people} />
      {/* What waits for an answer comes first, then what the Club runs and who's in it, then what's rarely changed. */}
      {people.pendingMembers.length > 0 && <AskingToJoin clubId={club.id} asking={people.pendingMembers} />}
      {people.leaguesWithPlayersGone.length > 0 && <ClubPlayersGone leagues={people.leaguesWithPlayersGone} />}
      <div className="flex flex-col gap-5 md:grid md:grid-cols-2 md:gap-x-8">
        <div className="flex flex-col gap-5">
          <ClubLeagues club={club} leagues={leagueList.leagues} endedCount={leagueList.endedCount} />
          <ClubSocials club={{ ...club, socials: socialList.socials }} />
          <ClubCoaching clubId={club.id} />
        </div>
        <div className="flex flex-col gap-5">
          <ClubManagers club={club} roles={people.roles} />
          <AddSomeone clubId={club.id} />
        </div>
      </div>
      <div className="flex flex-col gap-5 md:grid md:grid-cols-2 md:gap-x-8">
        <ClubCourts club={{ ...club, courts: courtList.courts }} />
        <div className="flex flex-col gap-5">
          <JoinLink club={club} code={joinLink.code ?? null} />
          <ClubRatingSwitch clubId={club.id} usesWorkedOutRating={people.usesWorkedOutRating} />
        </div>
      </div>
    </div>
  );
}

/** Nothing of its members. */
async function ClubForItsHelpers({ club }: { club: Club }): Promise<ReactNode> {
  const api = await apiWithSession();
  const params = { params: { path: { clubId: club.id } } };
  const [{ data: leagueList }, socialList] = await Promise.all([
    api.GET("/clubs/{clubId}/leagues", params),
    // The API refuses them to a League manager who has left the Club.
    club.canCreateSocials ? api.GET("/clubs/{clubId}/socials", params) : null,
  ]);
  if (!leagueList || (socialList && !socialList.data)) {
    throw new Error(`GET /clubs/${club.id}/leagues or /socials failed`);
  }

  return (
    <div className="flex flex-col gap-5">
      <ClubLeagues club={club} leagues={leagueList.leagues} endedCount={leagueList.endedCount} />
      {socialList?.data && <ClubSocials club={{ ...club, socials: socialList.data.socials }} />}
      {club.canManageCoaching && <ClubCoaching clubId={club.id} />}
    </div>
  );
}

/** One that counts no one opens nothing, but for the members. */
function ClubNumbers({ clubId, people }: { clubId: string; people: Schemas["GetClubResponse"] }): ReactNode {
  const members = membersHref(clubId);
  const numbers = [
    { label: "Members", count: people.memberCount, href: members },
    { label: "Asking to join", count: people.pendingMembers.length, href: people.pendingMembers.length > 0 && "#asking" },
    { label: "Pre-approved", count: people.inviteCount, href: people.inviteCount > 0 && `${members}#${PRE_APPROVED}` },
  ];
  return (
    <ul aria-label="Who's in the club" className="grid grid-cols-3 gap-2">
      {numbers.map(({ label, count, href }) => {
        const number = (
          <>
            <span className="font-display text-3xl leading-none font-black">
              {/* The members' page can take a moment on a cold server: a spinner meanwhile. */}
              {href ? <LinkPending className="size-7">{count}</LinkPending> : count}
            </span>{" "}
            <span className="text-sm">{label}</span>
          </>
        );
        const box = "flex h-full flex-col items-center gap-1 rounded-md px-2 py-3 text-center";
        return (
          <li key={label}>
            {href ? (
              <Link href={href} className={cx(box, "border-2 border-accent text-accent hover:bg-accent-muted")}>
                {number}
              </Link>
            ) : (
              <p className={cx(box, "border-2 border-transparent bg-surface-muted text-fg-muted")}>{number}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function JoinLink({ club, code }: { club: Club; code: string | null }): ReactNode {
  return (
    <Section id="join-link" title="Join link">
      <JoinLinkSwitch clubId={club.id} on={code !== null} />
      {code && (
        <>
          <CopyField
            id="join-link-url"
            label={`Link to ask to join ${club.name}`}
            hint="Share it in the club's chat or by email."
            value={publicUrl(joinPath(code))}
          />
          <div>
            <ResetJoinLink clubId={club.id} />
          </div>
        </>
      )}
    </Section>
  );
}

function AskingToJoin({ clubId, asking }: { clubId: string; asking: Schemas["PendingClubMember"][] }): ReactNode {
  return (
    // Its heading is what the number above goes to, below the page's sticky header.
    <Section id="asking" title="Asking to join" count={asking.length}>
      <ul aria-labelledby="asking" className="divide-y divide-border">
        {asking.map((player) => {
          const fields = { clubId, playerId: player.playerId };
          return (
            <RequestRow
              key={player.playerId}
              title={player.name}
              answers={
                <>
                  <Approve action={approveClubMember} fields={fields} label={`Approve ${player.name}`} />
                  <Decline action={removeClubMember} fields={fields} label={`Decline ${player.name}`} />
                </>
              }
            >
              {player.email}
            </RequestRow>
          );
        })}
      </ul>
    </Section>
  );
}

type Role = Schemas["ClubRoleSummary"];

function byPerson(roles: Role[]): [string, Role[]][] {
  const people = new Map<string, Role[]>();
  for (const role of roles) {
    people.set(role.userId, [...(people.get(role.userId) ?? []), role]);
  }
  return [...people];
}

/** An Admin chooses the Club's managers, so their role can't be taken here. */
function ClubManagers({ club, roles }: { club: Club; roles: Role[] }): ReactNode {
  const people = byPerson(roles);
  return (
    <Section id="managers" title="Managers" count={people.length}>
      <p className="text-sm text-fg-muted">
        Managers run the club, and an Admin chooses them. League managers create leagues, and run those they create or are given. Social
        managers create socials, and run those they create or are given. Coaching managers look after the coaching.
      </p>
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
              <ul aria-label={`Roles of ${email}`} className="flex flex-wrap gap-1 pt-1">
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
  LeagueManager: { action: removeLeagueManagerRole, runs: "create or run leagues", back: "they run the same ones again" },
  SocialManager: { action: removeSocialManagerRole, runs: "create or run socials", back: "they run the same ones again" },
  CoachingManager: { action: removeCoachingManagerRole, runs: "look after the coaching", back: "they can do it again" },
} as const;

/** Someone with a few has one button too, and its sheet asks which. */
function RemoveRole({
  club,
  userId,
  email,
  roles,
}: {
  club: Club;
  userId: string;
  email: string;
  roles: (keyof typeof REMOVALS)[];
}): ReactNode {
  const [first, ...others] = roles.map((role) => {
    const name = ROLE_NAMES[role].toLowerCase();
    return { ...REMOVALS[role], name, confirm: `Remove as ${name}` };
  });
  if (!first) return null;
  const several = others.length > 0;
  return (
    <RemoveSheet
      label={several ? `Remove a role from ${email}` : `Remove ${email} as ${first.name}`}
      title={several ? "Remove which role?" : `Remove as ${first.name}?`}
      action={first.action}
      fields={{ clubId: club.id, userId }}
      confirm={first.confirm}
      or={others.map(({ action, confirm }) => ({ action, confirm }))}
    >
      {several
        ? `${email} won't do that job at ${club.name} any more. They keep the roles you don't remove. Give it back, and they pick up where they left off.`
        : `${email} won't ${first.runs} at ${club.name} any more. Give the role back, and ${first.back}.`}
    </RemoveSheet>
  );
}

/** A name adds that Player now; none pre-approves the email. */
function AddSomeone({ clubId }: { clubId: string }): ReactNode {
  return (
    <Section id="add" title="Add someone">
      <form action={addToClub} className="flex flex-col gap-3">
        <input type="hidden" name="clubId" value={clubId} />
        <Field id="add-email" label="Their email address">
          {(control) => <Input {...control} name="email" type="email" required autoComplete="off" />}
        </Field>
        <Field
          id="add-name"
          label="Name (optional)"
          hint="With a name, that player is added now: use a parent's address for a child. Without one, they join with their own players once they sign in. Any players this address has already are let in too. We don't email them, so let them know."
        >
          {(control) => <Input {...control} name="name" maxLength={100} autoComplete="off" />}
        </Field>
        <SubmitButton variant="secondary" pendingLabel="Adding…">
          Add
        </SubmitButton>
      </form>
    </Section>
  );
}
