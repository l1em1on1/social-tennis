import { stageCloseWords, closeNotices } from "@/words/stage-close";
import type { ComponentProps, ReactNode } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatDates } from "@/lib/dates";
import { signed } from "@/lib/signed";
import { GamesToSettle } from "@/components/games-to-settle";
import { PartnerMessages, partnerSwapData } from "@/components/partner-messages";
import { PartnerSheet } from "@/components/partner-sheet";
import { StageCloseForm } from "@/components/stage-close-form";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { sideNames } from "@/lib/league";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";

import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: stageCloseWords.title };

/** Carried back through a refusal: only a well-formed one. */
const typed = (value: string | string[] | undefined): string | null =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

export default async function CloseStagePage({ params, searchParams }: PageProps<"/manage/leagues/[leagueId]/close">): Promise<ReactNode> {
  const [viewer, api, { leagueId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  const { start, end } = query;
  const notice = closeNotices.read(query);
  if (!viewer.manages || !isId(leagueId)) {
    notFound();
  }

  const { data: close, response } = await api.GET("/leagues/{leagueId}/close", { params: { path: { leagueId } } });
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (response.status === 409) {
    // Its last Stage has closed: the League has ended.
    redirect(`/manage/leagues/${leagueId}`);
  }
  if (!close) {
    throw new Error(`GET /leagues/${leagueId}/close failed with ${response.status}`);
  }

  const { stage } = close;
  // One tie can be both open and half marked (level for first and last): list it once.
  const sameTeams = (a: string[], b: string[]): boolean => [...a].sort().join() === [...b].sort().join();
  const name = (players: { name: string }[]): string => players.map((player) => player.name).join(" & ");
  const competitors = close.divisions.flatMap((division) => division.competitors);
  // Only a Foursomes Game has pairs, and every one of them does.
  const foursomes = close.divisions.some((division) => division.games.some((game) => game.firstPartnerTeamId));
  const teamName = (teamId: string): string => name(competitors.find((competitor) => competitor.teamId === teamId)?.players ?? []);
  const toSettle = (gameIds: string[]): ComponentProps<typeof GamesToSettle>["games"] =>
    close.divisions.flatMap((division) =>
      division.games
        .filter((game) => gameIds.includes(game.id))
        .map((game) => ({ id: game.id, division: division.number, sides: sideNames(game, teamName) })),
    );
  const unscored = toSettle(close.awaiting.unscoredGameIds);
  const queried = toSettle(close.awaiting.queriedGameIds);
  // Doubles Teams whose partner leaves at this close: the Manager names each new partner here, or takes
  // it back, before the Stage closes. Only then does the page need the League's Players and the Club's members.
  const leaving = close.awaiting.partnersLeaving;
  const [league, addable] =
    leaving.length > 0
      ? await Promise.all([
          api.GET("/leagues/{leagueId}", { params: { path: { leagueId } } }).then(({ data }) => data),
          api.GET("/leagues/{leagueId}/addable-players", { params: { path: { leagueId } } }).then(({ data }) => data?.players),
        ])
      : [undefined, undefined];
  // Without them the Manager couldn't name a new partner, and the close form stays hidden while one leaves, so a
  // failed read is an error, as on the League's page, never an empty screen.
  if (leaving.length > 0 && (!league || !addable)) {
    throw new Error(`GET /leagues/${leagueId} or its addable players failed`);
  }
  const swap = league && addable ? partnerSwapData(league, addable) : undefined;

  return (
    <PageColumn>
      <BackLink href={`/manage/leagues/${leagueId}`}>{stageCloseWords.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>
          {stageCloseWords.heading}
          {stage.number}
        </PageTitle>
        <p className="text-fg-muted">
          {formatDates(stage.startDate, stage.endDate)}
          {close.heldUp ? stageCloseWords.ended(formatDate(stage.endDate)) : stageCloseWords.early(formatDate(stage.endDate))}
        </p>
      </div>

      {notice && <ErrorState {...notice.words} />}
      <PartnerMessages query={query} />
      {swap && (
        <Card title={stageCloseWords.partnersFirst} aria-label={stageCloseWords.leaving}>
          <p className="mb-2 text-sm text-fg-muted">{stageCloseWords.replacePartner}</p>
          <ul aria-label={stageCloseWords.leavingList} className="flex flex-col gap-2 text-sm">
            {leaving.map((teamId) => (
              <li key={teamId} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{swap.leavingLine(teamId)}</span>
                <PartnerSheet
                  leagueId={leagueId}
                  team={swap.team(teamId)}
                  {...swap.sheet}
                  trigger={stageCloseWords.partner}
                  returnTo="close"
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {unscored.length > 0 && (
        <Card title={stageCloseWords.settle} aria-label={stageCloseWords.settle}>
          <p className="mb-2 text-sm text-fg-muted">{stageCloseWords.settleHint}</p>
          <GamesToSettle games={unscored} />
        </Card>
      )}
      {queried.length > 0 && (
        <Card title={stageCloseWords.disputed} aria-label={stageCloseWords.disputed}>
          <p className="mb-2 text-sm text-fg-muted">{stageCloseWords.disputeHint}</p>
          <GamesToSettle games={queried} label={stageCloseWords.disputed} />
        </Card>
      )}
      {unscored.length === 0 && queried.length === 0 && leaving.length === 0 && (
        <StageCloseForm
          // Rebuilt from what it shows: after a "things changed" refusal the URL changes only its query, so
          // Next keeps the form mounted, and its order and ticks must start again from the new data.
          key={JSON.stringify([close.divisions.map((division) => division.standings), close.waiting, close.replaceable])}
          leagueId={leagueId}
          stageNumber={stage.number}
          stageEnd={stage.endDate}
          leagueEnd={close.leagueEndDate}
          divisions={close.divisions.map((division) => ({
            number: division.number,
            teams: division.standings.map((standing) => {
              const difference = standing.gamesFor - standing.gamesAgainst;
              // What the Players said of a Foursomes tie: shown, and in order, for the Manager to keep or change.
              const marked = division.playersTies.find((tie) => tie.mark?.teamId === standing.teamId);
              return {
                teamId: standing.teamId,
                name: teamName(standing.teamId),
                rank: standing.rank,
                withdrawn: division.competitors.some((competitor) => competitor.teamId === standing.teamId && competitor.withdrawn),
                // Points first where they rank: "5 pts, 2–0, +5". In Foursomes, the games banked that rank them.
                record: foursomes
                  ? stageCloseWords.games({ games: standing.gamesFor, mark: marked?.place })
                  : `${standing.points != null ? stageCloseWords.points(standing.points) : ""}${standing.won}–${standing.lost}, ${signed(difference)}`,
              };
            }),
            // Ties still open, and those the Players marked, which the Manager can still reorder.
            ties: [
              ...close.awaiting.ties.filter((tie) => tie.division === division.number).map((tie) => tie.teamIds),
              ...division.playersTies.filter((tie) => tie.mark).map((tie) => tie.teamIds),
            ].filter((tie, index, all) => all.findIndex((other) => sameTeams(other, tie)) === index),
          }))}
          waiting={close.waiting.map((team) => ({ teamId: team.teamId, name: name(team.players) }))}
          replaceable={close.replaceable.map((team) => ({ teamId: team.teamId, name: name(team.players) }))}
          foursomes={foursomes}
          nextStage={
            close.nextStage
              ? { startDate: typed(start) ?? close.nextStage.startDate, endDate: typed(end) ?? close.nextStage.endDate }
              : null
          }
        />
      )}
    </PageColumn>
  );
}
