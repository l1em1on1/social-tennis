import { profileWords } from "@/words/profiles";
import { homeWords, welcomeNotices } from "@/words/home";
import type { ReactNode } from "react";
import { ChallengesCard } from "@/components/challenges-card";
import { NextCoachingCard } from "@/components/next-coaching-card";
import { NextSocialCard } from "@/components/next-social-card";
import { PlayerForm } from "@/components/player-form";
import { HeldUpNotice, owedGames, owedStandingIn, PlayerGames, PlayerLeagueCard, StandingInGames } from "@/components/player-league-games";
import { PushOfferCard } from "@/components/push-offer-card";
import { ButtonLink } from "@/components/ui/button";
import { clubStatsWords } from "@/words/club-stats";
import { StatsBanner } from "@/components/stats-banner";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { nextCoaching } from "@/lib/coaching";
import { nextAnswered, readMemberSocials } from "@/lib/member-socials";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";

/**
 * There's no list of Clubs to join: a Player asks through their Club's join
 * link, or a Manager adds them, so a Player in no Club yet is told how to get
 * in.
 */
export default async function Home({ searchParams }: PageProps<"/">): Promise<ReactNode> {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { actingPlayer } = viewer;
  const welcome = welcomeNotices.read(query);

  const clubs = actingPlayer?.clubs.filter((club) => club.approved) ?? [];
  const inAClub = clubs.length > 0;
  const waitingOn = actingPlayer?.clubs.filter((club) => !club.approved).map((club) => club.name) ?? [];
  // Switching the Acting Player switches all of it: their Games, and their next social and coaching.
  const [{ data: games }, socials, { data: coaching }, { data: challenged }] =
    actingPlayer && inAClub
      ? await Promise.all([
          api.GET("/players/{playerId}/games", { params: { path: { playerId: actingPlayer.id } } }),
          readMemberSocials(api),
          api.GET("/coaching"),
          api.GET("/players/{playerId}/challenges", { params: { path: { playerId: actingPlayer.id } } }),
        ])
      : ([{ data: undefined }, null, { data: undefined }, { data: undefined }] as const);
  if (actingPlayer && inAClub && !games) {
    throw new Error(`GET /players/${actingPlayer.id}/games failed`);
  }
  // Not before they've said who they are, and not with notifications off. What didn't load
  // leaves the offer out.
  const [{ data: notifications }, { data: device }] = actingPlayer
    ? await Promise.all([api.GET("/notifications/preference"), api.GET("/notifications/device")])
    : [{ data: undefined }, { data: undefined }];
  const publicKey = notifications?.on ? device?.publicKey : null;
  // Socials, coaching or challenges that didn't load leave their card out: Home is still about the Games.
  const nextSocial = actingPlayer && socials ? nextAnswered(socials, actingPlayer.id) : null;
  const nextSession = actingPlayer && coaching ? nextCoaching(coaching.clubs, actingPlayer.id) : null;
  const owed =
    (actingPlayer
      ? owedGames(
          (games?.leagues ?? []).flatMap((league) => league.games),
          actingPlayer.id,
        ).length
      : 0) + owedStandingIn(games?.standingIn ?? []).length;
  const standingIn = games?.standingIn ?? [];
  const anyChallenges = (challenged?.challenges.length ?? 0) > 0;
  const challengesCard = actingPlayer && challenged && <ChallengesCard challenges={challenged.challenges} playerId={actingPlayer.id} />;
  const anyGames = standingIn.length > 0 || (games?.leagues ?? []).some((league) => league.games.length > 0);

  return (
    <>
      <div className="flex flex-col gap-1">
        <PageTitle>{homeWords.title}</PageTitle>
        {games && (games.leagues.length > 0 || standingIn.length > 0) && (
          <p className="text-fg-muted">
            {actingPlayer?.name} · {owed === 0 ? homeWords.none : homeWords.owed(owed)}
          </p>
        )}
      </div>

      {clubs.length === 1 && <StatsBanner href={`/clubs/${clubs[0].id}/stats`}>{clubStatsWords.title}</StatsBanner>}
      {clubs.length > 1 && (
        <div>
          <h2 className="font-bold">{clubStatsWords.clubs}</h2>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {clubs.map((club) => (
              <StatsBanner key={club.id} href={`/clubs/${club.id}/stats`}>
                {club.name} · {clubStatsWords.title}
              </StatsBanner>
            ))}
          </div>
        </div>
      )}

      {/* First sign-in: nobody to play as yet. Not a gate: a login that only runs leagues can leave it. */}
      {!actingPlayer && (
        <Card title={homeWords.welcome}>
          {welcome && (
            <div className="mb-4">
              <ErrorState {...welcome.words} />
            </div>
          )}
          <PlayerForm id="welcome-name" label={homeWords.name} hint={homeWords.hint} submitLabel={homeWords.save} from="/" />
        </Card>
      )}

      {actingPlayer && !inAClub && (
        <Card title={waitingOn.length > 0 ? homeWords.waiting : homeWords.findClub}>
          <p className="text-fg-muted">
            {waitingOn.length > 0
              ? homeWords.pending({ name: actingPlayer.name, waitingOn })
              : viewer.managesClub
                ? homeWords.addSelf({ name: actingPlayer.name, email: viewer.email })
                : homeWords.askLink(viewer.email)}
          </p>
          {waitingOn.length === 0 && viewer.managesClub && (
            <ButtonLink href="/manage" variant="secondary" className="mt-4">
              {homeWords.manage}
            </ButtonLink>
          )}
        </Card>
      )}

      {/* Above everything, so Players see what holds a Stage up without asking. */}
      {games?.leagues
        .filter((league) => league.heldUp)
        .map((league) => (
          <HeldUpNotice key={league.leagueId} league={league} />
        ))}

      {notifications && device && publicKey && (
        <PushOfferCard on={device.on} publicKey={publicKey} userId={viewer.userId} groups={notifications} />
      )}

      {/* What they're coming to next: above the Games, and from md half the width each, as a League's card is. */}
      {actingPlayer && (nextSocial || nextSession) && (
        <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
          {nextSocial && <NextSocialCard week={nextSocial.week} playerId={actingPlayer.id} />}
          {nextSession && <NextCoachingCard {...nextSession} />}
        </div>
      )}

      {anyChallenges && challengesCard}

      {actingPlayer &&
        games &&
        (games.leagues.length === 0 && standingIn.length === 0 ? (
          !anyChallenges && (
            <EmptyState
              title={homeWords.noGames}
              description={homeWords.gamesHint(actingPlayer.name)}
              action={
                <ButtonLink href="/leagues" variant="secondary">
                  {homeWords.seeLeagues}
                </ButtonLink>
              }
            />
          )
        ) : (
          <>
            {/* The Games first: what to play or score next. A flex column below md: a bare grid would let a long word widen it. */}
            {anyGames && (
              <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
                <PlayerGames leagues={games.leagues} playerId={actingPlayer.id} />
                {standingIn.length > 0 && <StandingInGames games={standingIn} />}
              </div>
            )}
            {games.leagues.length > 0 && (
              <ul aria-label={homeWords.leagues} className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
                {games.leagues.map((league) => (
                  <li key={league.leagueId}>
                    <PlayerLeagueCard league={league} />
                  </li>
                ))}
              </ul>
            )}
          </>
        ))}

      {!anyChallenges && challengesCard}

      <p className="text-sm text-fg-muted">{profileWords.account.signedInAs(viewer.email)}</p>
    </>
  );
}
