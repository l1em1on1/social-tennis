import { manageWords } from "@/words/manage";
import { navigationWords } from "@/words/navigation";
import { addAccountWords } from "@/words/add-account";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ClubChallenges } from "@/components/club-challenges";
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
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { LinkPending } from "@/components/ui/link-pending";
import { Approve, Decline, RequestRow } from "@/components/ui/request-row";
import { SubmitButton } from "@/components/ui/submit-button";
import { addToClub, approveClubMember, removeClubMember } from "@/lib/actions/clubs";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { PRE_APPROVED, clubHref, membersHref } from "@/lib/club";
import { cx } from "@/lib/cx";
import { joinPath } from "@/lib/join";
import { managedClubs } from "@/lib/managed-clubs";
import { publicUrl } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { ClubManagers } from "./managers";
import { ClubNotice, CompetitionNotice } from "./notices";
import { PageTitle } from "@/components/shell/page-title";
import { TextLink } from "@/components/ui/text-link";
import { Section } from "@/components/ui/section";

export const metadata: Metadata = { title: navigationWords.manage };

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
      <PageTitle>{navigationWords.manage}</PageTitle>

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
    <nav aria-label={manageWords.other} className="flex flex-wrap items-center gap-x-4">
      <span className="text-fg-muted">{manageWords.other}:</span>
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
          <ClubCourts club={{ ...club, courts: courtList.courts }} />
          <JoinLink club={club} code={joinLink.code ?? null} />
          <ClubRatingSwitch clubId={club.id} usesWorkedOutRating={people.usesWorkedOutRating} />
          <ClubChallenges clubId={club.id} letsThemCount={people.letsChallengesCount} />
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
    { label: manageWords.members, count: people.memberCount, href: members },
    { label: manageWords.asking, count: people.pendingMembers.length, href: people.pendingMembers.length > 0 && "#asking" },
    { label: manageWords.approved, count: people.inviteCount, href: people.inviteCount > 0 && `${members}#${PRE_APPROVED}` },
  ];
  return (
    <ul aria-label={manageWords.counts} className="grid grid-cols-3 gap-2">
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
    <Section id="join-link" title={manageWords.link}>
      <JoinLinkSwitch clubId={club.id} on={code !== null} />
      {code && (
        <>
          <CopyField
            id="join-link-url"
            label={manageWords.linkLabel(club.name)}
            hint={manageWords.share}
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
    <Section id="asking" title={manageWords.asking} count={asking.length}>
      <ul aria-labelledby="asking" className="divide-y divide-border">
        {asking.map((player) => {
          const fields = { clubId, playerId: player.playerId };
          return (
            <RequestRow
              key={player.playerId}
              title={player.name}
              answers={
                <>
                  <Approve action={approveClubMember} fields={fields} label={manageWords.approve(player.name)} />
                  <Decline action={removeClubMember} fields={fields} label={manageWords.decline(player.name)} />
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

/** A name adds that Player now; none pre-approves the email. */
function AddSomeone({ clubId }: { clubId: string }): ReactNode {
  return (
    <Section id="add" title={manageWords.addSomeone}>
      <form action={addToClub} className="flex flex-col gap-3">
        <input type="hidden" name="clubId" value={clubId} />
        <Field id="add-email" label={manageWords.email}>
          {(control) => <Input {...control} name="email" type="email" required autoComplete="off" />}
        </Field>
        <Field id="add-name" label={manageWords.name} hint={addAccountWords.nameHint}>
          {(control) => <Input {...control} name="name" maxLength={100} autoComplete="off" />}
        </Field>
        <SubmitButton variant="secondary" pendingLabel={addAccountWords.adding}>
          {manageWords.add}
        </SubmitButton>
      </form>
    </Section>
  );
}
