import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClubCourts } from "@/components/club-courts";
import { ClubLeagues } from "@/components/club-leagues";
import { ClubPlayersGone } from "@/components/club-players-gone";
import { ClubRatingSwitch } from "@/components/club-rating-switch";
import { ClubSocials } from "@/components/club-socials";
import { CopyField } from "@/components/copy-field";
import { RememberClub } from "@/components/remember-club";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { LinkPending } from "@/components/ui/link-pending";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Approve, Decline, RequestRow } from "@/components/ui/request-row";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { SwitchForm } from "@/components/ui/switch-form";
import {
  addToClub,
  approveClubMember,
  removeClubMember,
  removeLeagueManagerRole,
  removeSocialManagerRole,
  resetJoinLink,
  turnOffJoinLink,
  turnOnJoinLink,
} from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { PRE_APPROVED, ROLE_NAMES, clubHref, membersHref } from "@/lib/club";
import { cx } from "@/lib/cx";
import { joinPath } from "@/lib/join";
import { managedClubs } from "@/lib/managed-clubs";
import { publicUrl } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { ClubNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Manage" };

type Schemas = components["schemas"];
type Club = Schemas["ClubSummary"];

/**
 * A Club as whoever runs it, or helps to, sees it. Hidden from the nav for anyone else, and refused here too, since a
 * URL can be typed. The API is the real gate: it refuses each call by role.
 */
export default async function ClubPage({ params, searchParams }: PageProps<"/manage/clubs/[clubId]">) {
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

      <Card title={club.name}>{club.canManage ? <ClubForItsManagers club={club} /> : <ClubForItsHelpers club={club} />}</Card>
    </>
  );
}

function OtherClubs({ clubs }: { clubs: Club[] }) {
  return (
    <nav aria-label="Your other clubs" className="flex flex-wrap items-center gap-x-4">
      <span className="text-fg-muted">Your other clubs:</span>
      {clubs.map((club) => (
        <Link key={club.id} href={clubHref(club.id)} className="inline-flex min-h-11 items-center font-medium text-accent underline">
          {club.name}
        </Link>
      ))}
    </nav>
  );
}

async function ClubForItsManagers({ club }: { club: Club }) {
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

/** The Leagues and Socials a League or Social manager runs there, and nothing of its members. */
async function ClubForItsHelpers({ club }: { club: Club }) {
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
    </div>
  );
}

/** How many are in, or on their way in, each opening them: one that counts no one opens nothing, but for the members. */
function ClubNumbers({ clubId, people }: { clubId: string; people: Schemas["GetClubResponse"] }) {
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

/** One shared link per Club: opening it lets someone ask to join. */
function JoinLink({ club, code }: { club: Club; code: string | null }) {
  const fields = { clubId: club.id };
  return (
    <section aria-labelledby="join-link" className="flex flex-col gap-2">
      <h3 id="join-link" className="font-semibold">
        Join link
      </h3>
      <SwitchForm
        action={code ? turnOffJoinLink : turnOnJoinLink}
        fields={fields}
        label="People can ask to join with a link"
        on={code !== null}
      >
        {code
          ? "You approve whoever asks, at the top of this page. Turn it off, and this link stops working for good."
          : "Turn it on to get a link to share: whoever opens it can ask to join."}
      </SwitchForm>
      {code && (
        <>
          <CopyField
            id="join-link-url"
            label={`Link to ask to join ${club.name}`}
            hint="Share it in the club's chat or by email."
            value={publicUrl(joinPath(code))}
          />
          <div>
            <Sheet title="Reset the join link?" trigger="Reset link" triggerVariant="secondary">
              <p className="text-fg-muted">
                You get a new link, and the one you&apos;ve shared stops working. Anyone who still has the old one needs the new one to ask
                to join.
              </p>
              <form action={resetJoinLink}>
                <HiddenFields fields={fields} />
                <SubmitButton variant="danger" fullWidth pendingLabel="Resetting…">
                  Reset it
                </SubmitButton>
              </form>
            </Sheet>
          </div>
        </>
      )}
    </section>
  );
}

function AskingToJoin({ clubId, asking }: { clubId: string; asking: Schemas["PendingClubMember"][] }) {
  return (
    // Its heading is what the number above goes to, below the page's sticky header.
    <section aria-labelledby="asking" className="flex flex-col">
      <h3 id="asking" className="scroll-mt-28 font-semibold">
        Asking to join ({asking.length})
      </h3>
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
    </section>
  );
}

type Role = Schemas["ClubRoleSummary"];

/** Each person with a role, and the roles they hold: a League manager can be a Social manager too. */
function byPerson(roles: Role[]): [string, Role[]][] {
  const people = new Map<string, Role[]>();
  for (const role of roles) {
    people.set(role.userId, [...(people.get(role.userId) ?? []), role]);
  }
  return [...people];
}

/**
 * Who has a role in a Club: its managers, whom an Admin chooses, and the League and Social managers its managers
 * choose, whom they can take the role from here.
 */
function ClubManagers({ club, roles }: { club: Club; roles: Role[] }) {
  const people = byPerson(roles);
  const removals = {
    LeagueManager: { action: removeLeagueManagerRole, runs: "leagues" },
    SocialManager: { action: removeSocialManagerRole, runs: "socials" },
  } as const;
  return (
    <section aria-labelledby="managers" className="flex flex-col gap-2">
      <h3 id="managers" className="font-semibold">
        Managers ({people.length})
      </h3>
      <p className="text-sm text-fg-muted">
        Managers run the club, and an Admin chooses them. League managers create leagues, and run those they create or are given. Social
        managers create socials, and run those they create or are given.
      </p>
      <ul className="divide-y divide-border">
        {people.map(([userId, held]) => (
          <li key={userId} className="flex flex-col gap-1 py-1.5">
            {/* The email is all that says who they are: never cut short. */}
            <p className="text-sm break-all">{held[0].email}</p>
            <ul aria-label={`Roles of ${held[0].email}`} className="flex flex-col gap-1">
              {held.map((role) => {
                const removal = role.role === "Manager" ? undefined : removals[role.role];
                const roleName = ROLE_NAMES[role.role].toLowerCase();
                return (
                  <li key={role.role} className="flex min-h-11 items-center justify-between gap-2">
                    <Badge tone={role.role === "Manager" ? "accent" : undefined}>{ROLE_NAMES[role.role]}</Badge>
                    {removal && (
                      <RemoveSheet
                        label={`Remove ${role.email} as ${roleName}`}
                        title={`Remove as ${roleName}?`}
                        action={removal.action}
                        fields={{ clubId: club.id, userId }}
                        confirm={`Remove as ${roleName}`}
                      >
                        {role.email} won&apos;t create or run {removal.runs} at {club.name} any more. Give the role back, and they run the
                        same ones again.
                      </RemoveSheet>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One form for both ways in: a name adds that Player now, none pre-approves the email. */
function AddSomeone({ clubId }: { clubId: string }) {
  return (
    <section aria-labelledby="add" className="flex flex-col gap-3">
      <h3 id="add" className="font-semibold">
        Add someone
      </h3>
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
    </section>
  );
}
