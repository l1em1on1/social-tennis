import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, formatDates } from "@/lib/dates";
import { DivisionGames } from "@/components/division-games";
import { LeagueSetupLines } from "@/components/league-setup-lines";
import { HeldUpBanner } from "@/components/held-up-banner";
import { StandingsTable } from "@/components/standings-table";
import { TieMarkForm, describePlayersTie, markedOtherWay } from "@/components/tie-mark-form";
import { tieNotices } from "@/components/tie-mark-notices";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DoneState, EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { isId } from "@/lib/ids";
import { describeManagers, gameLabel, labelledSide, regularsThen, sideNames, sidesOf, typeLabel } from "@/lib/league";
import { formatSets } from "@/lib/score";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Note } from "@/components/ui/note";
import { andList } from "@/lib/list";
import { describeStanding } from "@/lib/ordinal";

export const metadata: Metadata = { title: "Ladder" };

type Competitor = components["schemas"]["LadderCompetitor"];

/** A Team's Players, as one name: "Ann & Bob". */
const names = (competitor: Competitor): string => competitor.players.map((player) => player.name).join(" & ");

/**
 * A League's ladder: every Division this Stage from the top,
 * each with its Standings and who would move if the Stage closed now, and
 * every Game between its Teams, with its Score once entered and a
 * link to its Match screen. Past its deadline and still open, it says what
 * holds the Stage up. The Acting Player's Division is marked, with who they
 * play, or it says they aren't on the ladder. Only the League's Players and
 * managers see it: anyone else gets a 404. It names who runs it, and whoever
 * does has a way to its Manager page. A Foursomes Division is 4 Players with 3
 * Games of rotating pairs, ranked by the games each Player banked; a Player's
 * own Games name their partner first.
 */
export default async function LadderPage({ params, searchParams }: PageProps<"/leagues/[leagueId]">): Promise<ReactNode> {
  const [viewer, api, { leagueId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const tieNotice = tieNotices.read(query);
  if (!isId(leagueId)) {
    notFound();
  }

  const { data: ladder, response } = await api.GET("/leagues/{leagueId}/ladder", { params: { path: { leagueId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!ladder) {
    throw new Error(`GET /leagues/${leagueId}/ladder failed with ${response.status}`);
  }

  const back = <BackLink href="/leagues">Back to Leagues</BackLink>;
  const heading = (
    <div className="flex flex-col gap-1">
      <PageTitle>{ladder.name}</PageTitle>
      <p className="text-fg-muted">
        {ladder.clubName} · {typeLabel(ladder.type)}
      </p>
      {/* Who runs it, by name: never an email. */}
      <p className="text-sm text-fg-muted">{describeManagers(ladder.managers)}</p>
      {ladder.canManage && (
        <div className="mt-1">
          <ButtonLink href={`/manage/leagues/${ladder.id}`} variant="secondary">
            Manage this league
          </ButtonLink>
        </div>
      )}
    </div>
  );

  const setup = ladder.setup && (
    <Card title="How it's played" aria-label="How it's played">
      <div className="text-sm text-fg-muted">
        <LeagueSetupLines setup={ladder.setup} />
      </div>
    </Card>
  );

  const { stage } = ladder;
  if (!stage) {
    return (
      <>
        {back}
        {heading}
        <EmptyState
          title="Not started yet"
          description="The manager's still adding players. The ladder shows up once they start the league."
        />
        {setup}
      </>
    );
  }

  const foursomes = ladder.type === "Foursomes";
  const me = viewer.actingPlayer?.id;
  // The API lets in a login with any of its Players in the League, and says which;
  // the Acting Player may be another of them (a parent switched to a child who isn't in it).
  const actingInLeague = viewer.actingPlayer ? ladder.yourPlayerIds.includes(viewer.actingPlayer.id) : false;
  /** Whether the acting Player is in this Team. */
  const isMe = (competitor: Competitor): boolean => competitor.players.some((player) => player.playerId === me);
  const mine = ladder.divisions.find((division) => division.competitors.some(isMe));
  const opponents = mine?.competitors.filter((competitor) => !isMe(competitor)).map(names) ?? [];
  const competitors = ladder.divisions.flatMap((division) => division.competitors);
  /** A Team's name by its id, from anywhere on the ladder; empty for one that isn't on it. */
  const teamName = (teamId: string): string => {
    const team = competitors.find((competitor) => competitor.teamId === teamId);
    return team ? names(team) : "";
  };
  const list = andList(opponents);
  const myTeams = competitors.filter(isMe).map((competitor) => competitor.teamId);
  // Where the Acting Player is in their Division, once it has a Score: before one, everyone's level.
  const myStanding = mine?.standings.some((standing) => standing.played > 0)
    ? mine.standings.find((standing) => myTeams.includes(standing.teamId))
    : undefined;

  return (
    <>
      {back}
      {heading}
      <p className="text-sm">
        <strong>Stage {stage.number}</strong>{" "}
        <span className="text-fg-muted">
          {formatDates(stage.startDate, stage.endDate)}.
          {!ladder.ended &&
            ` ${
              foursomes
                ? "Each Division plays 3 games, everyone partnering each of the others once, by"
                : "Everyone in a Division plays everyone else in it once, by"
            } ${formatDate(stage.endDate)}.`}
        </span>
      </p>

      {ladder.ended && (
        <Note>
          <p>That&apos;s a wrap: the league&apos;s over, and this is how its last Stage finished.</p>
        </Note>
      )}
      {ladder.heldUp && (
        <HeldUpBanner
          stageNumber={stage.number}
          endDate={stage.endDate}
          unscored={ladder.divisions.flatMap((division) =>
            division.games
              .filter((game) => ladder.awaiting.unscoredGameIds.includes(game.id))
              .map((game) => ({ gameId: game.id, label: gameLabel(game, teamName) })),
          )}
          ties={ladder.awaiting.ties.map((tie) => ({
            division: tie.division,
            teamIds: tie.teamIds,
            names: tie.teamIds.map(teamName),
          }))}
          partnersLeaving={ladder.awaiting.partnersLeaving.map((teamId) => ({ teamId, name: teamName(teamId) }))}
        />
      )}

      {tieNotice && <ErrorState {...tieNotice.words} />}

      {mine && ladder.ended ? (
        <DoneState tone="accent">
          {myStanding ? (
            <>
              You finished <strong>{describeStanding({ ...myStanding, of: mine.standings.length })}</strong> in Division {mine.number}.
            </>
          ) : (
            <>
              You were in <strong>Division {mine.number}</strong>.
            </>
          )}
        </DoneState>
      ) : mine ? (
        <DoneState tone="accent">
          You&apos;re in <strong>Division {mine.number}</strong>.{" "}
          {foursomes ? (
            <>
              You play 3 games with and against <strong>{list}</strong> by {formatDate(stage.endDate)}: arrange each game between the four
              of you.
            </>
          ) : (
            <>
              You play <strong>{list}</strong> by {formatDate(stage.endDate)}: arrange each game between you.
            </>
          )}
        </DoneState>
      ) : actingInLeague ? (
        <DoneState>
          {viewer.actingPlayer?.name} {ladder.ended ? "wasn't on the ladder for the last Stage" : "isn't on the ladder this Stage"}. If
          that&apos;s a mistake, ask the manager.
        </DoneState>
      ) : (
        // Not in this League: another of the login's Players is, or a Manager is looking.
        viewer.actingPlayer && (
          <DoneState>
            {viewer.actingPlayer.name} isn&apos;t in this league.{" "}
            <Link href="/leagues" className="font-medium text-accent underline">
              See {viewer.actingPlayer.name}&apos;s leagues
            </Link>
          </DoneState>
        )
      )}

      <ol aria-label="Ladder" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        {ladder.divisions.map((division) => {
          const ours = division === mine;
          /** A Team's name by its id, from this Division; empty for one that isn't in it. */
          const nameOf = (teamId: string): string => {
            const team = division.competitors.find((competitor) => competitor.teamId === teamId);
            return team ? names(team) : "";
          };
          /** The names of a Team's Players, from this Division; none for a Team that isn't in it. */
          const playersOf = (teamId: string): string[] =>
            division.competitors.find((competitor) => competitor.teamId === teamId)?.players.map((player) => player.name) ?? [];
          const divisionNames = Object.fromEntries(division.competitors.map((competitor) => [competitor.teamId, names(competitor)]));
          return (
            <li key={division.number}>
              <Card
                title={`Division ${division.number}`}
                aria-label={`Division ${division.number}`}
                aside={ours ? <Badge tone="accent">You</Badge> : undefined}
                className={cx(ours && "border-2 border-accent")}
              >
                <StandingsTable
                  number={division.number}
                  foursomes={foursomes ? { gameNotPlayed: division.games.some((game) => game.notPlayed) } : undefined}
                  standings={division.standings}
                  names={divisionNames}
                  mine={division.competitors.filter(isMe).map((competitor) => competitor.teamId)}
                  withdrawn={division.competitors.filter((competitor) => competitor.withdrawn).map((competitor) => competitor.teamId)}
                />
                {/* A Foursomes tie its Players settle: theirs to say; everyone else reads it. */}
                {division.playersTies.map((playersTie) =>
                  // Once the League has ended, nothing more is said: it reads as it closed.
                  ours && me && !ladder.ended ? (
                    <div key={playersTie.place} className="mt-3">
                      <TieMarkForm
                        leagueId={ladder.id}
                        playerId={me}
                        division={division.number}
                        tie={playersTie}
                        names={divisionNames}
                        otherWay={markedOtherWay(playersTie, division.playersTies)}
                      />
                    </div>
                  ) : (
                    <p key={playersTie.place} className="mt-2 text-sm">
                      {describePlayersTie(playersTie, divisionNames)}
                    </p>
                  ),
                )}
                <DivisionGames
                  division={division.number}
                  games={division.games.map((game) => ({
                    ...game,
                    sides: sideNames(game, regularsThen(game, nameOf, playersOf), myTeams),
                    ours: sidesOf(game)
                      .flat()
                      .some((teamId) => myTeams.includes(teamId)),
                    withdrawn: division.competitors.some(
                      (competitor) => competitor.withdrawn && sidesOf(game).flat().includes(competitor.teamId),
                    ),
                    // From the side named first: a Foursomes Player's own pair may be Side 2.
                    result: game.score && formatSets(game.score.sets, labelledSide(game, myTeams)),
                  }))}
                />
              </Card>
            </li>
          );
        })}
      </ol>
      {setup}
    </>
  );
}
