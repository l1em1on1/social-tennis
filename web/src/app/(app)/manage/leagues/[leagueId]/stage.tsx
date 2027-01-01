import { leagueManagerWords } from "@/words/league-management";
import { stageCloseWords } from "@/words/stage-close";
import type { ComponentProps, ReactNode } from "react";
import { formatDates } from "@/lib/dates";
import { DivisionMark } from "@/components/division-mark";
import { GamesToSettle } from "@/components/games-to-settle";
import { PartnerSheet } from "@/components/partner-sheet";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DoneState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { moveTeam } from "@/lib/actions/league-teams";
import { sideNames } from "@/lib/league";
import type { Notice, Query } from "@/lib/writes/core";
import { moveNotices } from "@/words/league-notices";
import type { Ladder, League } from "./roster";
import type { PartnerSwap } from "@/components/partner-messages";

export function CurrentStage({
  league,
  stage,
  ladder,
  swap,
  query,
}: {
  league: League;
  stage: NonNullable<League["stage"]>;
  ladder: Ladder | undefined;
  swap: PartnerSwap;
  query: Query;
}): ReactNode {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        {ladder?.ended ? <Badge>{leagueManagerWords.endedBadge}</Badge> : <Badge tone="success">{leagueManagerWords.startedBadge}</Badge>}{" "}
        <span className="text-fg-muted">
          {leagueManagerWords.stage({ number: stage.number, ended: !!ladder?.ended, dates: formatDates(stage.startDate, stage.endDate) })}
        </span>
      </p>
      <div>
        <ButtonLink href={`/leagues/${league.id}`} variant="secondary">
          {leagueManagerWords.ladder}
        </ButtonLink>
      </div>
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        {ladder && <ToDo ladder={ladder} stageNumber={stage.number} swap={swap} />}
        {/* A Foursomes Division is always 4, playing its rotation together: nobody moves mid-Stage. */}
        {ladder && !ladder.ended && league.type !== "Foursomes" && (
          <MoveTeamCard ladder={ladder} notice={moveNotices.read(query)} moved={typeof query.team === "string" ? query.team : undefined} />
        )}
      </div>
    </div>
  );
}

function ToDo({ ladder, stageNumber, swap }: { ladder: Ladder; stageNumber: number; swap: PartnerSwap }): ReactNode {
  if (ladder.ended) {
    return (
      <Card title={leagueManagerWords.ended} aria-label={leagueManagerWords.todo}>
        <p className="text-sm text-fg-muted">{leagueManagerWords.finished}</p>
      </Card>
    );
  }

  const competitors = ladder.divisions.flatMap((division) => division.competitors);
  const name = (teamId: string): string =>
    competitors
      .find((competitor) => competitor.teamId === teamId)
      ?.players.map((player) => player.name)
      .join(" & ") ?? "";
  const toSettle = (gameIds: string[]): ComponentProps<typeof GamesToSettle>["games"] =>
    ladder.divisions.flatMap((division) =>
      division.games
        .filter((game) => gameIds.includes(game.id))
        .map((game) => ({ id: game.id, division: division.number, sides: sideNames(game, name) })),
    );
  const unscored = toSettle(ladder.awaiting.unscoredGameIds);
  const queried = toSettle(ladder.awaiting.queriedGameIds);
  const { ties, partnersLeaving } = ladder.awaiting;
  return (
    <Card
      title={leagueManagerWords.beforeClose}
      aria-label={leagueManagerWords.todo}
      aside={ladder.heldUp ? <Badge tone="warning">{leagueManagerWords.heldUp}</Badge> : undefined}
    >
      {unscored.length === 0 && queried.length === 0 && ties.length === 0 && partnersLeaving.length === 0 ? (
        <p className="text-sm text-fg-muted">{leagueManagerWords.nothing}</p>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          {unscored.length > 0 && (
            <Section id="no-score" title={leagueManagerWords.unscored} note={leagueManagerWords.byDivision}>
              <GamesToSettle games={unscored} />
            </Section>
          )}
          {queried.length > 0 && (
            <Section id="queried" title={leagueManagerWords.disputed} note={leagueManagerWords.byDivision}>
              <GamesToSettle games={queried} label={leagueManagerWords.disputed} />
            </Section>
          )}
          {ties.length > 0 && (
            <Section id="ties" title={leagueManagerWords.ties}>
              <ul aria-label={leagueManagerWords.ties} className="flex flex-col gap-2">
                {ties.map((tie) => (
                  <li key={`${tie.division}:${tie.teamIds.join()}`} className="flex items-center gap-2">
                    <span>
                      <DivisionMark division={tie.division} />
                      <span className="sr-only">:</span>
                    </span>{" "}
                    <span className="min-w-0 break-words">{tie.teamIds.map(name).join(", ")}</span>
                  </li>
                ))}
              </ul>
              <p className="text-fg-muted">{leagueManagerWords.tiesHint}</p>
            </Section>
          )}
          {partnersLeaving.length > 0 && (
            <Section id="partners-leaving" title={stageCloseWords.leavingList}>
              <ul aria-label={stageCloseWords.leavingList} className="flex flex-col gap-2">
                {partnersLeaving.map((teamId) => (
                  <li key={teamId} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words">{swap.leavingLine(teamId)}</span>
                    <PartnerSheet leagueId={ladder.id} team={swap.team(teamId)} {...swap.sheet} trigger={stageCloseWords.partner} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
      <div className="mt-4">
        <ButtonLink href={`/manage/leagues/${ladder.id}/close`} variant={ladder.heldUp ? "primary" : "secondary"}>
          {stageCloseWords.heading(stageNumber)}
        </ButtonLink>
      </div>
    </Card>
  );
}

/**
 * The exceptional movement, by a path of its own and not the close's Relegation: the Team starts at the bottom of the
 * Division it's moved to and plays everyone there still playing, and its Games in the one it leaves are dropped. A move sends the
 * page back with its notice, and the Team it moved beside it.
 */
function MoveTeamCard({ ladder, notice, moved }: { ladder: Ladder; notice?: Notice<typeof moveNotices.words>; moved?: string }): ReactNode {
  const teams = ladder.divisions.flatMap((division) =>
    division.competitors.map((competitor) => ({
      teamId: competitor.teamId,
      division: division.number,
      name: competitor.players.map((player) => player.name).join(" & "),
      withdrawn: competitor.withdrawn,
    })),
  );
  const movedTeam = teams.find((team) => team.teamId === moved);
  // A withdrawn one stays in its place until the close.
  const movable = teams.filter((team) => !team.withdrawn);
  return (
    <Card title={leagueManagerWords.moveTeam} aria-label={leagueManagerWords.moveTeam}>
      <div className="flex flex-col gap-3">
        {notice?.code === "moved" && movedTeam && (
          <DoneState tone="success" compact>
            {notice.words(movedTeam)}
          </DoneState>
        )}
        {notice?.kind === "refused" && <ErrorState {...notice.words} />}
        <p className="text-sm text-fg-muted">{leagueManagerWords.moveHint}</p>
        <form action={moveTeam} className="flex flex-col gap-3">
          <input type="hidden" name="leagueId" value={ladder.id} />
          <Field id="move-team" label={leagueManagerWords.team}>
            {(control) => (
              <Select {...control} name="teamId" required defaultValue="">
                <option value="" disabled>
                  {leagueManagerWords.pickTeam}
                </option>
                {movable.map((team) => (
                  <option key={team.teamId} value={team.teamId}>
                    {leagueManagerWords.inDivision({ team: team.name, division: team.division })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="move-division" label={leagueManagerWords.destination}>
            {(control) => (
              <Select {...control} name="toDivision" required defaultValue="">
                <option value="" disabled>
                  {leagueManagerWords.pickDivision}
                </option>
                {ladder.divisions.map((division) => (
                  <option key={division.number} value={division.number}>
                    {leagueManagerWords.division(division.number)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" pendingLabel={leagueManagerWords.moving}>
            {leagueManagerWords.move}
          </SubmitButton>
        </form>
      </div>
    </Card>
  );
}
