import { NextSocialCard } from "@/components/next-social-card";
import { PlayerForm } from "@/components/player-form";
import { HeldUpNotice, owedGames, owedStandingIn, PlayerLeagueGames, StandingInGames } from "@/components/player-league-games";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { nextAnswered, readMemberSocials } from "@/lib/member-socials";
import { getViewer } from "@/lib/viewer";
import { welcomeNotices } from "./notices";

/**
 * Home (#42, wireframe P2): the Acting Player's Games this Stage in each of
 * their Leagues, the Scores they still owe, the deadlines, and any Stage held
 * up, and the Games they stand in for as a sub (#11), with their next social, the soonest week they've said In or
 * Maybe to (#15). It is also where a new User says who they are. There's no list of Clubs
 * to join (#222): a Player asks through their Club's join link, or a Manager
 * adds them, so a Player in no Club yet is told how to get in.
 */
export default async function Home({ searchParams }: PageProps<"/">) {
  const [viewer, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const { actingPlayer } = viewer;
  // Why the name in the welcome card didn't save, if it didn't (#288).
  const welcome = welcomeNotices.read(query);

  const clubs = actingPlayer?.clubs.filter((club) => club.approved) ?? [];
  const inAClub = clubs.length > 0;
  const waitingOn = actingPlayer?.clubs.filter((club) => !club.approved).map((club) => club.name) ?? [];
  // Switching the Acting Player switches all of it: their Games, and their next social (#15).
  const [{ data: games, error: gamesError }, socials] =
    actingPlayer && inAClub
      ? await Promise.all([
          api.GET("/players/{playerId}/games", { params: { path: { playerId: actingPlayer.id } } }),
          readMemberSocials(api, clubs),
        ])
      : ([{ data: undefined, error: undefined }, null] as const);
  // Socials that didn't load leave the card out: Home is still about the Games.
  const nextSocial = actingPlayer && socials ? nextAnswered(socials, actingPlayer.id) : null;
  const owed =
    (games?.leagues ?? []).flatMap((league) => (actingPlayer ? owedGames(league, actingPlayer.id) : [])).length +
    owedStandingIn(games?.standingIn ?? []).length;
  // Games they stand in for (#11), in Leagues they may not be in.
  const standingIn = games?.standingIn ?? [];

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl leading-none font-black">Home</h1>
        {games && (games.leagues.length > 0 || standingIn.length > 0) && (
          <p className="text-fg-muted">
            {actingPlayer?.name} · {owed === 0 ? "no scores owed" : `${owed} ${owed === 1 ? "score" : "scores"} needed`}
          </p>
        )}
      </div>

      {/* First sign-in: nobody to play as yet. Not a gate: a login that only runs leagues can leave it. */}
      {!actingPlayer && (
        <Card title="Welcome! What's your name?">
          {welcome && (
            <div className="mb-4">
              <ErrorState {...welcome.words} />
            </div>
          )}
          <PlayerForm
            id="welcome-name"
            label="Your name"
            hint="It's the name other players see on ladders and scores. You can change it in Profiles."
            submitLabel="Save my name"
            from="/"
          />
        </Card>
      )}

      {actingPlayer && !inAClub && (
        // Not in a Club yet: how to get in (#222).
        <Card title={waitingOn.length > 0 ? "Waiting to join" : "Join your club"}>
          <p className="text-fg-muted">
            {waitingOn.length > 0
              ? `We've passed ${actingPlayer.name}'s request to join ${waitingOn.join(" and ")} to the club's manager. Once you're in, your leagues and games show up here.`
              : viewer.managesClub
                ? `Want to play too? Add ${viewer.email} to your club on Manage, and ${actingPlayer.name} is in straight away. Your leagues and games then show up here.`
                : `Ask your club's manager for its join link, or to add ${viewer.email}. Once you're in, your leagues and games show up here.`}
          </p>
          {waitingOn.length === 0 && viewer.managesClub && (
            <ButtonLink href="/manage" variant="secondary" className="mt-4">
              Go to Manage
            </ButtonLink>
          )}
        </Card>
      )}

      {/* Above everything, so Players see what holds a Stage up without asking (wireframe P2). */}
      {games?.leagues
        .filter((league) => league.heldUp)
        .map((league) => (
          <HeldUpNotice key={league.leagueId} league={league} />
        ))}

      {/* Their next social, the night they're coming to (#15): beside the Games on a wide screen, above them on a phone. */}
      {actingPlayer && nextSocial && (
        <div className="flex flex-col md:grid md:grid-cols-2 md:items-start">
          <NextSocialCard week={nextSocial.week} playerId={actingPlayer.id} />
        </div>
      )}

      {actingPlayer &&
        inAClub &&
        (gamesError || !games ? (
          <ErrorState title="Your games didn't load" description="The server isn't reachable right now. Try again shortly." />
        ) : games.leagues.length === 0 && standingIn.length === 0 ? (
          <EmptyState
            title="No games yet"
            description={`${actingPlayer.name}'s games show up here once a league they're in starts. Ask to join one, or the league's manager can add you.`}
            action={
              <ButtonLink href="/leagues" variant="secondary">
                See leagues
              </ButtonLink>
            }
          />
        ) : (
          <>
            {/* A column on a phone, as before; two from md (#225). A bare grid would let a long word widen it. */}
            {games.leagues.length > 0 && (
              <ul aria-label="Your leagues" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
                {games.leagues.map((league) => (
                  <li key={league.leagueId}>
                    <PlayerLeagueGames league={league} playerId={actingPlayer.id} />
                  </li>
                ))}
              </ul>
            )}
            {standingIn.length > 0 && <StandingInGames games={standingIn} />}
          </>
        ))}

      <p className="text-sm text-fg-muted">Signed in as {viewer.email}</p>
    </>
  );
}
