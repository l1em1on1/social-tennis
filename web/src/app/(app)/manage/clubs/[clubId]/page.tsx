import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClubCourts } from "@/components/club-courts";
import { ClubPlayersGone } from "@/components/club-players-gone";
import { ClubSocials } from "@/components/club-socials";
import { CopyField } from "@/components/copy-field";
import { RememberClub } from "@/components/remember-club";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ButtonRow } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addToClub,
  approveClubMember,
  removeClubMember,
  removeLeagueManagerRole,
  removeSocialManagerRole,
  resetJoinLink,
  turnOffJoinLink,
  turnOnJoinLink,
} from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { ROLE_NAMES, clubHref, membersHref } from "@/lib/club";
import { joinPath } from "@/lib/join";
import { describeStructure, formatDates, typeLabel } from "@/lib/league";
import { managedClubs } from "@/lib/managed-clubs";
import { publicUrl } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { ClubNotice } from "./notices";

export const metadata: Metadata = { title: "Manage" };

type Schemas = components["schemas"];
type Club = Schemas["ClubSummary"];

/**
 * A Club as whoever runs it, or helps to, sees it. Hidden from the nav for anyone else, and refused here too, since a
 * URL can be typed. The API is the real gate: it refuses each call by role.
 */
export default async function ClubPage({ params, searchParams }: PageProps<"/manage/clubs/[clubId]">) {
  const [viewer, { clubId }, query] = await Promise.all([getViewer(), params, searchParams]);
  if (!viewer.manages) {
    notFound();
  }
  const clubs = await managedClubs();
  const club = clubs.find(({ id }) => id === clubId);
  if (!club) {
    notFound();
  }

  return (
    <>
      <h1 className="text-4xl leading-none font-black">Manage</h1>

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
      {/* From md, two columns: what the Club runs | who's in it. */}
      <div className="flex flex-col gap-5 md:grid md:grid-cols-2 md:gap-x-8">
        <div className="flex flex-col gap-5">
          {people.leaguesWithPlayersGone.length > 0 && <ClubPlayersGone leagues={people.leaguesWithPlayersGone} />}
          <ClubLeagues club={club} leagues={leagueList.leagues} />
          <ClubSocials club={{ ...club, socials: socialList.socials }} />
          <ClubCourts club={{ ...club, courts: courtList.courts }} />
          <JoinLink club={club} code={joinLink.code ?? null} />
        </div>
        <div className="flex flex-col gap-5">
          <AskingToJoin clubId={club.id} asking={people.pendingMembers} />
          <ClubManagers clubId={club.id} roles={people.roles} />
          <AddSomeone clubId={club.id} />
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
      {(club.canCreateLeagues || leagueList.leagues.length > 0) && <ClubLeagues club={club} leagues={leagueList.leagues} />}
      {socialList?.data && <ClubSocials club={{ ...club, socials: socialList.data.socials }} />}
    </div>
  );
}

function ClubNumbers({ clubId, people }: { clubId: string; people: Schemas["GetClubResponse"] }) {
  const numbers = [
    { label: "Members", count: people.memberCount },
    { label: "Asking to join", count: people.pendingMembers.length },
    { label: "Pre-approved", count: people.inviteCount },
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-2">
        {numbers.map(({ label, count }) => (
          <div key={label} className="flex flex-col-reverse justify-end rounded-md bg-surface-muted px-2 py-3 text-center">
            <dt className="text-sm text-fg-muted">{label}</dt>
            <dd className="font-display text-3xl leading-none font-black">{count}</dd>
          </div>
        ))}
      </dl>
      <ButtonLink href={membersHref(clubId)} variant="secondary" className="md:self-start">
        See the members
      </ButtonLink>
    </div>
  );
}

/** The Leagues of a Club the caller runs, each opening its own page, and a new one for whoever may create it. */
function ClubLeagues({ club, leagues }: { club: Club; leagues: Schemas["ClubLeague"][] }) {
  return (
    <section aria-labelledby="leagues" className="flex flex-col gap-2">
      <h3 id="leagues" className="font-semibold">
        Leagues ({leagues.length})
      </h3>
      {leagues.length === 0 ? (
        <p className="text-sm text-fg-muted">{club.canManage ? "No leagues yet." : "You don't run a league here yet."}</p>
      ) : (
        <ul className="divide-y divide-border">
          {leagues.map((league) => (
            <li key={league.id} className="flex flex-col gap-1 py-3">
              <div className="flex items-center justify-between gap-3">
                <Link href={`/manage/leagues/${league.id}`} className="font-medium text-accent underline">
                  {league.name}
                </Link>
                <div className="flex gap-1">
                  {league.stage && <Badge tone="success">Started</Badge>}
                  {Number(league.pendingRequestCount) > 0 && <Badge tone="warning">{`${league.pendingRequestCount} asking`}</Badge>}
                </div>
              </div>
              <p className="text-sm text-fg-muted">
                {typeLabel(league.type)} · {describeStructure(league)}
              </p>
              <p className="text-sm text-fg-muted">
                {formatDates(league.startDate, league.endDate)} · {league.participantCount} in
              </p>
            </li>
          ))}
        </ul>
      )}
      {club.canCreateLeagues && (
        <ButtonLink href={`/manage/leagues/new?club=${club.id}`} variant="secondary">
          New league
        </ButtonLink>
      )}
    </section>
  );
}

/** One shared link per Club (ADR-0032): opening it lets someone ask to join. */
function JoinLink({ club, code }: { club: Club; code: string | null }) {
  return (
    <section aria-labelledby="join-link" className="flex flex-col gap-2">
      <h3 id="join-link" className="font-semibold">
        Join link
      </h3>
      {code ? (
        <>
          <CopyField
            id="join-link-url"
            label={`Link to ask to join ${club.name}`}
            hint="Share it in the club's chat or by email. Whoever opens it can ask to join, and you approve them below."
            value={publicUrl(joinPath(code))}
          />
          <ButtonRow>
            <form action={resetJoinLink}>
              <input type="hidden" name="clubId" value={club.id} />
              <SubmitButton variant="secondary" pendingLabel="Resetting…">
                Reset link
              </SubmitButton>
            </form>
            <form action={turnOffJoinLink}>
              <input type="hidden" name="clubId" value={club.id} />
              <SubmitButton variant="secondary" pendingLabel="Turning off…">
                Turn off
              </SubmitButton>
            </form>
          </ButtonRow>
          <p className="text-sm text-fg-muted">Resetting makes a new link, and the old one stops working.</p>
        </>
      ) : (
        <>
          <p className="text-sm text-fg-muted">It&apos;s off. Turn it on to get a link to share: whoever opens it can ask to join.</p>
          <form action={turnOnJoinLink}>
            <input type="hidden" name="clubId" value={club.id} />
            <SubmitButton variant="secondary" pendingLabel="Turning on…">
              Turn on the join link
            </SubmitButton>
          </form>
        </>
      )}
    </section>
  );
}

function AskingToJoin({ clubId, asking }: { clubId: string; asking: Schemas["PendingClubMember"][] }) {
  return (
    <section aria-labelledby="asking" className="flex flex-col gap-2">
      <h3 id="asking" className="font-semibold">
        Asking to join ({asking.length})
      </h3>
      {asking.length === 0 ? (
        <p className="text-sm text-fg-muted">Nobody is waiting.</p>
      ) : (
        <ul className="divide-y divide-border">
          {asking.map((player) => (
            <li key={player.playerId} className="flex items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{player.name}</p>
                <p className="truncate text-sm text-fg-muted">{player.email}</p>
              </div>
              <form action={approveClubMember}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="playerId" value={player.playerId} />
                <SubmitIconButton icon="check" tone="accent" label={`Approve ${player.name}`} />
              </form>
              <form action={removeClubMember}>
                <input type="hidden" name="clubId" value={clubId} />
                <input type="hidden" name="playerId" value={player.playerId} />
                <SubmitIconButton icon="cross" tone="danger" label={`Decline ${player.name}`} />
              </form>
            </li>
          ))}
        </ul>
      )}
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
function ClubManagers({ clubId, roles }: { clubId: string; roles: Role[] }) {
  const people = byPerson(roles);
  const removals = { LeagueManager: removeLeagueManagerRole, SocialManager: removeSocialManagerRole } as const;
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
                const remove = role.role === "Manager" ? undefined : removals[role.role];
                return (
                  <li key={role.role} className="flex items-center justify-between gap-2">
                    <Badge tone={role.role === "Manager" ? "accent" : undefined}>{ROLE_NAMES[role.role]}</Badge>
                    {remove && (
                      <form action={remove}>
                        <input type="hidden" name="clubId" value={clubId} />
                        <input type="hidden" name="userId" value={userId} />
                        <SubmitIconButton
                          icon="cross"
                          tone="danger"
                          label={`Remove ${role.email} as ${ROLE_NAMES[role.role].toLowerCase()}`}
                        />
                      </form>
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
