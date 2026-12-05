import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClubCourts } from "@/components/club-courts";
import { ClubSocials } from "@/components/club-socials";
import { CopyField } from "@/components/copy-field";
import { LevelRatingButton, LevelRatingSheet } from "@/components/level-rating-sheet";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ButtonRow } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addToClub,
  approveClubMember,
  grantLeagueManagerRole,
  grantSocialManagerRole,
  removeClubMember,
  removeLeagueManagerRole,
  removeSocialManagerRole,
  resetJoinLink,
  turnOffJoinLink,
  turnOnJoinLink,
  withdrawClubInvite,
} from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { joinPath } from "@/lib/join";
import { describeStructure, formatDates, typeLabel } from "@/lib/league";
import { publicUrl } from "@/lib/session";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Manage" };

const errors: Record<string, { title: string; description: string }> = {
  email: { title: "That email address didn't work", description: "Check it for typos, then try again." },
  player: {
    title: "That player wasn't added",
    description: "Check the email address, and type a name of up to 100 characters, without tabs.",
  },
  grading: {
    title: "That didn't save",
    description: "Pick a level from the list, and give a rating that's a whole number from 1 to 10,000.",
  },
  // A level or rating for someone who left the club while the sheet was open (#15).
  gone: {
    title: "That didn't save",
    description: "They're not in the club any more, so there's no level or rating to give them.",
  },
  // A court's form (#352).
  court: { title: "That court didn't save", description: "Give it a number from 1 to 99, and pick its surface from the list." },
  "court-taken": { title: "That court didn't save", description: "The club has a court with that number already. Give it another." },
};

type ClubRole = components["schemas"]["ClubRoleSummary"];

/** What each role is called on the page (#110, #220, #15). */
const ROLE_NAMES: Record<ClubRole["role"], string> = {
  Manager: "Manager",
  LeagueManager: "League manager",
  SocialManager: "Social manager",
};

/** Each person with a role, and the roles they hold: a League manager can be a Social manager too (#15). */
function byPerson(roles: ClubRole[]): [string, ClubRole[]][] {
  const people = new Map<string, ClubRole[]>();
  for (const role of roles) {
    people.set(role.userId, [...(people.get(role.userId) ?? []), role]);
  }
  return [...people];
}

/** Members by the email of the login holding them, in the order the logins first appear. */
function groupByEmail<T extends { email: string }>(members: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const member of members) {
    groups.set(member.email, [...(groups.get(member.email) ?? []), member]);
  }
  return [...groups];
}

/** The Leagues of a Club the caller runs, each opening its own page (#5), and a new one for whoever may create it (#220). */
function ClubLeagues({
  club,
}: {
  club: { id: string; canManage: boolean; canCreateLeagues: boolean; leagues: components["schemas"]["ClubLeague"][] };
}) {
  return (
    <section aria-labelledby={`leagues-${club.id}`} className="flex flex-col gap-2">
      <h3 id={`leagues-${club.id}`} className="font-semibold">
        Leagues ({club.leagues.length})
      </h3>
      {club.leagues.length === 0 ? (
        <p className="text-sm text-fg-muted">{club.canManage ? "No leagues yet." : "You don't run a league here yet."}</p>
      ) : (
        <ul className="divide-y divide-border">
          {club.leagues.map((league) => (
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

/**
 * Who has a role in a Club (#110, #220, #15): its managers, whom an Admin chooses, and the League and Social managers
 * its managers choose. One entry per person, with each role they hold and, for the two its managers give, a way to take it.
 */
function ClubManagers({ club }: { club: { id: string; roles: ClubRole[] } }) {
  const people = byPerson(club.roles);
  const removals = { LeagueManager: removeLeagueManagerRole, SocialManager: removeSocialManagerRole } as const;
  return (
    <section aria-labelledby={`managers-${club.id}`} className="mt-5 flex flex-col gap-2">
      <h3 id={`managers-${club.id}`} className="font-semibold">
        Managers ({people.length})
      </h3>
      <p className="text-sm text-fg-muted">
        Managers run the club, and an Admin chooses them. League managers create leagues, and run those they create or are given. Social
        managers create socials, and run those they create or are given.
      </p>
      <ul className="divide-y divide-border">
        {people.map(([userId, roles]) => (
          <li key={userId} className="flex flex-col gap-1 py-1.5">
            {/* The email is all that says who they are: never cut short. */}
            <p className="text-sm break-all">{roles[0].email}</p>
            <ul aria-label={`Roles of ${roles[0].email}`} className="flex flex-col gap-1">
              {roles.map((role) => {
                const remove = role.role === "Manager" ? undefined : removals[role.role];
                return (
                  <li key={role.role} className="flex items-center justify-between gap-2">
                    <Badge tone={role.role === "Manager" ? "accent" : undefined}>{ROLE_NAMES[role.role]}</Badge>
                    {remove && (
                      <form action={remove}>
                        <input type="hidden" name="clubId" value={club.id} />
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

/**
 * Manager area: each Club's Leagues (each opens its own page, #5) and Socials
 * (#15), and who is in the Club, for its managers; a League manager (#220) has
 * only the Leagues they run, and a Social manager the Socials they run. The Club's join link is shared, reset and turned off here (#222),
 * and the requests it brings approved or declined; someone is added by email,
 * with a name to add their Player now or without one to pre-approve the email
 * (#224), members removed, and a pre-approval taken back. A Club manager gives each member the Club's Level for
 * them and a Rating here (#15, #340, ADR-0007), and makes them a League or Social manager.
 *
 * Hidden from the nav for non-Managers, and refused here too, since a URL can
 * be typed. The API is the real gate: it refuses each call by role.
 */
export default async function ManagePage({ searchParams }: PageProps<"/manage">) {
  const [viewer, api, { error, invited, added, graded, court }] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const problem = typeof error === "string" ? errors[error] : undefined;
  if (!viewer.manages) {
    notFound();
  }

  const { data: clubList } = await api.GET("/clubs");
  if (!clubList) {
    throw new Error("GET /clubs failed");
  }
  const clubs = await Promise.all(
    clubList.clubs.map(async (club) => {
      const params = { params: { path: { clubId: club.id } } };
      // Only someone who may run Socials there reads them (#15): a League manager who has left the Club can't.
      const socials = async () => {
        if (!club.canCreateSocials) return [];
        const { data: socialList } = await api.GET("/clubs/{clubId}/socials", params);
        if (!socialList) {
          throw new Error(`GET /clubs/${club.id}/socials failed`);
        }
        return socialList.socials;
      };
      // A League manager (#220) sees their own Leagues in a Club, and a Social manager their Socials (#15): nothing of its members.
      if (!club.canManage) {
        const [{ data: leagueList }, socialList] = await Promise.all([api.GET("/clubs/{clubId}/leagues", params), socials()]);
        if (!leagueList) {
          throw new Error(`GET /clubs/${club.id}/leagues failed`);
        }
        return {
          ...club,
          leagues: leagueList.leagues,
          socials: socialList,
          members: [],
          invites: [],
          roles: [],
          joinCode: null,
          courts: [],
        };
      }
      const [{ data }, { data: leagueList }, { data: joinLink }, { data: courtList }, socialList] = await Promise.all([
        api.GET("/clubs/{clubId}/members", params),
        api.GET("/clubs/{clubId}/leagues", params),
        api.GET("/clubs/{clubId}/join-link", params),
        api.GET("/clubs/{clubId}/courts", params),
        socials(),
      ]);
      if (!data || !leagueList || !joinLink || !courtList) {
        throw new Error(`GET /clubs/${club.id}/members, /leagues, /join-link or /courts failed`);
      }
      return {
        ...club,
        ...data,
        leagues: leagueList.leagues,
        socials: socialList,
        joinCode: joinLink.code ?? null,
        courts: courtList.courts,
      };
    }),
  );

  return (
    <>
      <h1 className="text-4xl leading-none font-black">Manage</h1>

      {problem && <ErrorState title={problem.title} description={problem.description} />}
      {typeof added === "string" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Done! <strong>{added}</strong> is in the club.
        </p>
      )}
      {typeof graded === "string" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Got it! <strong>{graded}</strong>&apos;s level and rating are saved.
        </p>
      )}
      {typeof court === "string" && /^\d{1,2}$/.test(court) && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          Got it! <strong>Court {Number(court)}</strong> is saved.
        </p>
      )}
      {typeof invited === "string" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          All set! <strong>{invited}</strong> is pre-approved. If they have a player already, they&apos;re in the club now. If not,
          they&apos;re in as soon as they sign in with that address and save their name. We don&apos;t email them, so let them know.
        </p>
      )}

      {clubs.length === 0 && <EmptyState title="No clubs yet" description="An Admin sets up the club." />}

      {clubs.map((club) => {
        const waiting = club.members.filter((member) => !member.approved);
        const members = club.members.filter((member) => member.approved);

        if (!club.canManage) {
          // Leagues for whoever runs or may create one there, Socials likewise (#15): a Social manager alone has no Leagues to see.
          const leagues = club.canCreateLeagues || club.leagues.length > 0;
          return (
            <Card key={club.id} title={club.name}>
              <div className="flex flex-col gap-5">
                {leagues && <ClubLeagues club={club} />}
                {club.canCreateSocials && <ClubSocials club={club} />}
              </div>
            </Card>
          );
        }
        const rolesOf = (userId: string) => club.roles.filter((role) => role.userId === userId).map((role) => role.role);

        return (
          <Card key={club.id} title={club.name}>
            {/* From md, two columns (#225): the Club's Leagues and link | who's in it. */}
            <div className="md:grid md:grid-cols-2 md:gap-x-8">
              <div className="flex flex-col gap-5">
                <ClubLeagues club={club} />
                <ClubSocials club={club} />
                <ClubCourts club={club} />

                {/* One shared link per Club (#222, ADR-0032): opening it lets someone ask to join, approved below. */}
                <section aria-labelledby={`join-link-${club.id}`} className="flex flex-col gap-2">
                  <h3 id={`join-link-${club.id}`} className="font-semibold">
                    Join link
                  </h3>
                  {club.joinCode ? (
                    <>
                      <CopyField
                        id={`join-link-url-${club.id}`}
                        label={`Link to ask to join ${club.name}`}
                        hint="Share it in the club's chat or by email. Whoever opens it can ask to join, and you approve them below."
                        value={publicUrl(joinPath(club.joinCode))}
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
                      <p className="text-sm text-fg-muted">
                        It&apos;s off. Turn it on to get a link to share: whoever opens it can ask to join.
                      </p>
                      <form action={turnOnJoinLink}>
                        <input type="hidden" name="clubId" value={club.id} />
                        <SubmitButton variant="secondary" pendingLabel="Turning on…">
                          Turn on the join link
                        </SubmitButton>
                      </form>
                    </>
                  )}
                </section>
              </div>
              <div>
                <section aria-labelledby={`waiting-${club.id}`} className="mt-5 flex flex-col gap-2 md:mt-0">
                  <h3 id={`waiting-${club.id}`} className="font-semibold">
                    Asking to join ({waiting.length})
                  </h3>
                  {waiting.length === 0 ? (
                    <p className="text-sm text-fg-muted">Nobody is waiting.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {waiting.map((member) => (
                        // One line: who, and approve or decline beside them (#224).
                        <li key={member.playerId} className="flex items-center gap-2 py-1.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{member.name}</p>
                            <p className="truncate text-sm text-fg-muted">{member.email}</p>
                          </div>
                          <form action={approveClubMember}>
                            <input type="hidden" name="clubId" value={club.id} />
                            <input type="hidden" name="playerId" value={member.playerId} />
                            <SubmitIconButton icon="check" tone="accent" label={`Approve ${member.name}`} />
                          </form>
                          <form action={removeClubMember}>
                            <input type="hidden" name="clubId" value={club.id} />
                            <input type="hidden" name="playerId" value={member.playerId} />
                            <SubmitIconButton icon="cross" tone="danger" label={`Decline ${member.name}`} />
                          </form>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section aria-labelledby={`members-${club.id}`} className="mt-5 flex flex-col gap-2">
                  <h3 id={`members-${club.id}`} className="font-semibold">
                    Members ({members.length})
                  </h3>
                  {members.length === 0 ? (
                    <p className="text-sm text-fg-muted">No members yet.</p>
                  ) : (
                    // One entry per login, with the Players it holds: a parent and their children sit together.
                    // One level-and-rating sheet for them all, which each member's pencil opens (#15).
                    <LevelRatingSheet>
                      <ul className="divide-y divide-border">
                        {groupByEmail(members).map(([email, held]) => {
                          const roles = rolesOf(held[0].userId);
                          // A Club manager's role covers the other two, so there's nothing to give them.
                          const canGive = roles.includes("Manager")
                            ? []
                            : (["LeagueManager", "SocialManager"] as const).filter((role) => !roles.includes(role));
                          return (
                            <li key={email} className="flex flex-col py-2">
                              <div className="flex items-center gap-2">
                                <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">{email}</p>
                                {/* Up to three badges don't fit in a row beside an email on a phone: they stack, at the right. */}
                                {(!held[0].signedIn || roles.length > 0) && (
                                  <div className="flex min-w-0 flex-wrap justify-end gap-1">
                                    {!held[0].signedIn && <Badge>Not signed in yet</Badge>}
                                    {roles.map((role) => (
                                      <Badge key={role} tone={role === "Manager" ? "accent" : undefined}>
                                        {ROLE_NAMES[role]}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {canGive.length > 0 && (
                                  <Sheet
                                    title={`Role for ${held.map((member) => member.name).join(", ")}`}
                                    triggerIcon="more"
                                    trigger={`Role for ${email}`}
                                  >
                                    <p className="text-fg-muted">
                                      A league manager creates leagues at {club.name}, and runs those they create or are given. A social
                                      manager does the same for its socials. Neither manages the club or its members.
                                    </p>
                                    {canGive.includes("LeagueManager") && (
                                      <form action={grantLeagueManagerRole}>
                                        <input type="hidden" name="clubId" value={club.id} />
                                        <input type="hidden" name="userId" value={held[0].userId} />
                                        <SubmitButton fullWidth pendingLabel="Saving…">
                                          Make league manager
                                          <span className="sr-only">
                                            {" "}
                                            of {club.name} ({email})
                                          </span>
                                        </SubmitButton>
                                      </form>
                                    )}
                                    {canGive.includes("SocialManager") && (
                                      <form action={grantSocialManagerRole}>
                                        <input type="hidden" name="clubId" value={club.id} />
                                        <input type="hidden" name="userId" value={held[0].userId} />
                                        <SubmitButton variant="secondary" fullWidth pendingLabel="Saving…">
                                          Make social manager
                                          <span className="sr-only">
                                            {" "}
                                            of {club.name} ({email})
                                          </span>
                                        </SubmitButton>
                                      </form>
                                    )}
                                  </Sheet>
                                )}
                              </div>
                              <ul aria-label={`Players of ${email}`} className="flex flex-col">
                                {held.map((member) => (
                                  // One line: the name, its level and gender, giving its level and rating (#15), and removing it (#224).
                                  <li key={member.playerId} className="flex items-center gap-2">
                                    <p className="min-w-0 flex-1 truncate">
                                      <span className="font-medium">{member.name}</span>
                                      <span className="text-sm text-fg-muted">
                                        {" · "}
                                        {[member.level === null ? null : `Level ${member.level}`, member.gender]
                                          .filter(Boolean)
                                          .join(" · ") || "No level or gender yet"}
                                      </span>
                                    </p>
                                    <LevelRatingButton
                                      member={{
                                        clubId: club.id,
                                        playerId: member.playerId,
                                        name: member.name,
                                        level: member.level,
                                        rating: member.rating,
                                      }}
                                    />
                                    {/* Behind a sheet: removing is one tap away from a name in a list. */}
                                    <Sheet
                                      title={`Remove ${member.name}?`}
                                      triggerIcon="trash"
                                      triggerTone="danger"
                                      trigger={`Remove ${member.name}`}
                                    >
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
                                  </li>
                                ))}
                              </ul>
                            </li>
                          );
                        })}
                      </ul>
                    </LevelRatingSheet>
                  )}
                </section>

                <ClubManagers club={club} />

                {/* One form for both ways in (#224): a name adds that Player now, none pre-approves the email. */}
                <section aria-labelledby={`add-${club.id}`} className="mt-5 flex flex-col gap-3">
                  <h3 id={`add-${club.id}`} className="font-semibold">
                    Add someone
                  </h3>
                  <form action={addToClub} className="flex flex-col gap-3">
                    <input type="hidden" name="clubId" value={club.id} />
                    <Field id={`add-email-${club.id}`} label="Their email address">
                      {(control) => <Input {...control} name="email" type="email" required autoComplete="off" />}
                    </Field>
                    <Field
                      id={`add-name-${club.id}`}
                      label="Name (optional)"
                      hint="With a name, that player is added now: use a parent's address for a child. Without one, they join with their own players once they sign in. Any players this address has already are let in too. We don't email them, so let them know."
                    >
                      {(control) => <Input {...control} name="name" maxLength={100} autoComplete="off" />}
                    </Field>
                    <SubmitButton variant="secondary" pendingLabel="Adding…">
                      Add
                    </SubmitButton>
                  </form>
                  {club.invites.length > 0 && (
                    <>
                      <h4 className="text-sm font-semibold">Pre-approved, no player yet</h4>
                      <ul aria-label="Pre-approved addresses" className="divide-y divide-border">
                        {club.invites.map((invite) => (
                          <li key={invite.id} className="flex items-center gap-2 py-0.5">
                            <span className="min-w-0 flex-1 truncate text-sm">{invite.email}</span>
                            <form action={withdrawClubInvite}>
                              <input type="hidden" name="clubId" value={club.id} />
                              <input type="hidden" name="inviteId" value={invite.id} />
                              <SubmitIconButton icon="cross" tone="danger" label={`Withdraw pre-approval for ${invite.email}`} />
                            </form>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              </div>
            </div>
          </Card>
        );
      })}
    </>
  );
}
