import { StatsBanner } from "@/components/stats-banner";
import { leagueStatsWords } from "@/words/league-stats";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDate, formatDates } from "@/lib/dates";
import { LeagueSetupLines } from "@/components/league-setup-lines";
import { HeldUpBanner } from "@/components/held-up-banner";
import { tieNotices } from "@/components/tie-mark-notices";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { describeManagers, gameLabel, typeLabel } from "@/lib/league";
import { getViewer } from "@/lib/viewer";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Note } from "@/components/ui/note";
import { DivisionCard } from "./division-card";
import { teamName } from "./teams";
import { YourPlace } from "./your-place";

export const metadata: Metadata = { title: "Ladder" };

/** Only the League's Players and managers see it: anyone else gets a 404. */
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

  const competitors = ladder.divisions.flatMap((division) => division.competitors);
  const nameOf = (teamId: string): string => teamName(competitors, teamId);
  const labelled = (gameIds: string[]): { gameId: string; label: string }[] =>
    ladder.divisions
      .flatMap((division) => division.games)
      .filter((game) => gameIds.includes(game.id))
      .map((game) => ({ gameId: game.id, label: gameLabel(game, nameOf) }));

  return (
    <>
      {back}
      {heading}
      <StatsBanner href={`/leagues/${leagueId}/stats`}>{leagueStatsWords.title}</StatsBanner>
      <p className="text-sm">
        <strong>Stage {stage.number}</strong>{" "}
        <span className="text-fg-muted">
          {formatDates(stage.startDate, stage.endDate)}.
          {!ladder.ended &&
            ` ${
              ladder.type === "Foursomes"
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
          unscored={labelled(ladder.awaiting.unscoredGameIds)}
          queried={labelled(ladder.awaiting.queriedGameIds)}
          ties={ladder.awaiting.ties.map((tie) => ({
            division: tie.division,
            teamIds: tie.teamIds,
            names: tie.teamIds.map(nameOf),
          }))}
          partnersLeaving={ladder.awaiting.partnersLeaving.map((teamId) => ({ teamId, name: nameOf(teamId) }))}
        />
      )}

      {tieNotice && <ErrorState {...tieNotice.words} />}

      <YourPlace ladder={ladder} stageEnd={stage.endDate} player={viewer.actingPlayer} />

      <ol aria-label="Ladder" className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        {ladder.divisions.map((division) => (
          <li key={division.number}>
            <DivisionCard ladder={ladder} division={division} playerId={viewer.actingPlayer?.id} />
          </li>
        ))}
      </ol>
      {setup}
    </>
  );
}
