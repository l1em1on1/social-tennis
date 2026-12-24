import type { ReactNode } from "react";
import { formatDates } from "@/lib/dates";
import { DivisionMark } from "@/components/division-mark";
import { GamesToSettle } from "@/components/games-to-settle";
import { PartnerSheet } from "@/components/partner-sheet";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DoneState, ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { moveTeam } from "@/lib/actions/leagues";
import { sideNames } from "@/lib/league";
import type { Notice, Query } from "@/lib/writes/core";
import { moveNotices } from "./notices";
import type { Ladder, League, PartnerSwap } from "./roster";

/** The Stage under way: when it runs, what holds its close up, and moving a Team. */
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
        {ladder?.ended ? <Badge>Ended</Badge> : <Badge tone="success">Started</Badge>}{" "}
        <span className="text-fg-muted">
          Stage {stage.number} {ladder?.ended ? "ran" : "runs"} {formatDates(stage.startDate, stage.endDate)}.
        </span>
      </p>
      <div>
        <ButtonLink href={`/leagues/${league.id}`} variant="secondary">
          See the ladder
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

/**
 * What the manager settles before the Stage can close: each Game nobody scored, to record or mark not played on its
 * Match screen; each tie that decides who moves, which they order when they close it; and each partner leaving then.
 */
function ToDo({ ladder, stageNumber, swap }: { ladder: Ladder; stageNumber: number; swap: PartnerSwap }) {
  if (ladder.ended) {
    return (
      <Card title="The league's over" aria-label="To do">
        <p className="text-sm text-fg-muted">Its last Stage is closed. The ladder shows how it finished.</p>
      </Card>
    );
  }

  const competitors = ladder.divisions.flatMap((division) => division.competitors);
  const name = (teamId: string) =>
    competitors
      .find((competitor) => competitor.teamId === teamId)
      ?.players.map((player) => player.name)
      .join(" & ") ?? "";
  const unscored = ladder.divisions.flatMap((division) =>
    division.games.filter((game) => ladder.awaiting.unscoredGameIds.includes(game.id)).map((game) => ({ game, division: division.number })),
  );
  const { ties, partnersLeaving } = ladder.awaiting;
  return (
    <Card
      title="To do before the Stage closes"
      aria-label="To do"
      aside={ladder.heldUp ? <Badge tone="warning">Held up</Badge> : undefined}
    >
      {unscored.length === 0 && ties.length === 0 && partnersLeaving.length === 0 ? (
        <p className="text-sm text-fg-muted">Nothing to settle: every game has a score or is marked not played.</p>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          {unscored.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold">
                Games with no score <span className="font-normal text-fg-muted">· by Division</span>
              </h3>
              <GamesToSettle
                games={unscored.map(({ game, division }) => ({
                  id: game.id,
                  division,
                  sides: sideNames(game, name),
                }))}
              />
            </div>
          )}
          {ties.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold">Ties that decide who moves</h3>
              <ul aria-label="Ties that decide who moves" className="flex flex-col gap-2">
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
              <p className="text-fg-muted">You put them in order when you close the Stage.</p>
            </div>
          )}
          {partnersLeaving.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold">Partners leaving at the close</h3>
              <ul aria-label="Partners leaving at the close" className="flex flex-col gap-2">
                {partnersLeaving.map((teamId) => (
                  <li key={teamId} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words">{swap.leavingLine(teamId)}</span>
                    <PartnerSheet leagueId={ladder.id} team={swap.team(teamId)} {...swap.sheet} trigger="Name the new partner" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="mt-4">
        <ButtonLink href={`/manage/leagues/${ladder.id}/close`} variant={ladder.heldUp ? "primary" : "secondary"}>
          Close Stage {stageNumber}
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
function MoveTeamCard({ ladder, notice, moved }: { ladder: Ladder; notice?: Notice<typeof moveNotices.words>; moved?: string }) {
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
    <Card title="Move a Team" aria-label="Move a Team">
      <div className="flex flex-col gap-3">
        {notice?.code === "moved" && movedTeam && (
          <DoneState tone="success" compact>
            {notice.words(movedTeam)}
          </DoneState>
        )}
        {notice?.kind === "refused" && <ErrorState {...notice.words} />}
        <p className="text-sm text-fg-muted">
          For the exceptional case, such as rebalancing after someone leaves. A Team with a result this Stage moves at the close instead.
        </p>
        <form action={moveTeam} className="flex flex-col gap-3">
          <input type="hidden" name="leagueId" value={ladder.id} />
          <Field id="move-team" label="Team">
            {(control) => (
              <Select {...control} name="teamId" required defaultValue="">
                <option value="" disabled>
                  Pick a Team
                </option>
                {movable.map((team) => (
                  <option key={team.teamId} value={team.teamId}>
                    {team.name} · Division {team.division}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="move-division" label="To Division">
            {(control) => (
              <Select {...control} name="toDivision" required defaultValue="">
                <option value="" disabled>
                  Pick a Division
                </option>
                {ladder.divisions.map((division) => (
                  <option key={division.number} value={division.number}>
                    Division {division.number}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" pendingLabel="Moving…">
            Move
          </SubmitButton>
        </form>
      </div>
    </Card>
  );
}
