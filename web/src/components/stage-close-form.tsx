"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  CloseDivisionCard,
  JoiningTeams,
  NextStageDates,
  WithdrawnPlaces,
  type CloseDivision,
  type NamedTeam,
} from "@/components/stage-close-sections";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { Note } from "@/components/ui/note";
import { closeStage, type CloseStageState } from "@/lib/actions/leagues";
import { formatDate } from "@/lib/dates";
import { relegate } from "@/lib/league";

export interface StageCloseFormProps {
  leagueId: string;
  stageNumber: number;
  stageEnd: string;
  leagueEnd: string;
  divisions: CloseDivision[];
  waiting: NamedTeam[];
  /** In Foursomes, Players. */
  replaceable: NamedTeam[];
  /** A withdrawn Player must be replaced, so the Division stays 4. */
  foursomes: boolean;
  /** None when this Stage is the League's last. */
  nextStage: { startDate: string; endDate: string } | null;
}

/**
 * Where each Team goes is as the close will do it (`relegate`). Confirming
 * sends the order, and the API refuses it if the Standings have changed since.
 */
export function StageCloseForm({
  leagueId,
  stageNumber,
  stageEnd,
  leagueEnd,
  divisions,
  waiting,
  replaceable,
  foursomes,
  nextStage,
}: StageCloseFormProps): ReactNode {
  const [state, action] = useActionState<CloseStageState, FormData>(closeStage, { errors: {} });
  const [orders, setOrders] = useState(() => divisions.map((division) => division.teams.map((team) => team.teamId)));
  const [joining, setJoining] = useState<string[]>([]);
  // Who takes each withdrawn Team's place, by its Team id: none until the Manager picks one.
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const ends = nextStage === null;
  const next = ends ? null : relegate(orders, joining);
  const divisionOf = (teamId: string): number => (next ? next.findIndex((division) => division.includes(teamId)) + 1 : 0);
  const withdrawn = divisions.flatMap((division) => division.teams.filter((team) => team.withdrawn));
  const replacing = Object.values(replacements);
  // These two check first what the API's close refuses (`StageClose.CloseAsync`): change them with it.
  // Foursomes needs a Player for every place: with too few waiting, the close can't go ahead yet.
  const tooFewWaiting = !ends && foursomes && withdrawn.length > replaceable.length;
  // Elsewhere a Division may shrink, but not under 2 (`League.MinDivisionSize`): count each one next Stage, joiners
  // in, withdrawn Teams nobody replaces out.
  const withdrawnIds = new Set(withdrawn.map((team) => team.teamId));
  const tooSmall =
    next && !foursomes
      ? next
          .map((division, index) => ({
            number: index + 1,
            size: division.filter((id) => !withdrawnIds.has(id) || replacements[id]).length,
          }))
          .filter((division) => division.size < 2)
      : [];
  // What to tell the Manager for such a Division: nobody waits at all, or everyone waiting is already joining or
  // taking another place, or there's still a Team to name.
  const freeToName = replaceable.some((team) => !replacing.includes(team.teamId) && !joining.includes(team.teamId));
  const replace = (withdrawnId: string, teamId: string): void =>
    setReplacements((current) => {
      const others = Object.fromEntries(Object.entries(current).filter(([id]) => id !== withdrawnId));
      return teamId ? { ...others, [withdrawnId]: teamId } : others;
    });
  const swap = (division: number, at: number, by: -1 | 1): void =>
    setOrders((current) =>
      current.map((order, index) => {
        if (index !== division) return order;
        const swapped = [...order];
        [swapped[at], swapped[at + by]] = [swapped[at + by], swapped[at]];
        return swapped;
      }),
    );

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="leagueId" value={leagueId} />
      {orders.map((order, index) => (
        <input key={index} type="hidden" name="division" value={order.join(",")} />
      ))}
      {joining.map((teamId) => (
        <input key={teamId} type="hidden" name="joining" value={teamId} />
      ))}
      {Object.entries(replacements).map(([withdrawnId, teamId]) => (
        <input key={withdrawnId} type="hidden" name="replacement" value={`${withdrawnId}:${teamId}`} />
      ))}
      {state.errors.form && <ErrorState title="The Stage didn't close" description={state.errors.form.join(" ")} />}
      {/* Who takes a withdrawn Team's place: a Foursomes Player unreplaced, or a Division left under 2. */}
      {state.errors.replacements && <ErrorState title="The Stage didn't close" description={state.errors.replacements.join(" ")} />}

      {ends && (
        <Note>
          <p>This is the League&apos;s last Stage: it ended on {formatDate(leagueEnd)}. Closing it ends the League, and nobody moves.</p>
        </Note>
      )}

      <ol aria-label="Divisions" className="flex flex-col gap-3">
        {divisions.map((division, d) => (
          <li key={division.number}>
            <CloseDivisionCard
              division={division}
              order={orders[d]}
              onSwap={(at, by) => swap(d, at, by)}
              nextDivisionOf={next ? divisionOf : undefined}
              replaced={(teamId) => replacements[teamId] !== undefined}
            />
          </li>
        ))}
      </ol>

      {!ends && withdrawn.length > 0 && (
        <WithdrawnPlaces
          withdrawn={withdrawn}
          replaceable={replaceable}
          replacements={replacements}
          joining={joining}
          onReplace={replace}
          nextDivisionOf={divisionOf}
          nextStageNumber={stageNumber + 1}
          foursomes={foursomes}
        >
          {tooSmall.map((division) => (
            <ErrorState
              key={division.number}
              title={`Division ${division.number} would have ${division.size === 0 ? "no Teams" : "one Team"}`}
              description={
                replaceable.length === 0
                  ? "Nobody is waiting for a place: add a Team to the league on its page first, then come back to close the Stage."
                  : freeToName
                    ? "A Division needs at least 2: name a Team waiting for a place to take a withdrawn Team's place there."
                    : "A Division needs at least 2, and every Team waiting is joining or taking another place: untick a joining Team, or change a pick, to name it here."
              }
            />
          ))}
          {tooFewWaiting && (
            <ErrorState
              title={
                replaceable.length === 0
                  ? "Nobody is waiting for a place"
                  : `Only ${replaceable.length} waiting for ${withdrawn.length} places`
              }
              description="Add a player to the league on its page first, then come back to close the Stage."
            />
          )}
        </WithdrawnPlaces>
      )}

      {!ends && waiting.length > 0 && (
        <JoiningTeams
          waiting={waiting}
          joining={joining}
          taken={replacing}
          onChange={setJoining}
          nextStageNumber={stageNumber + 1}
          lastDivision={divisions.length}
        />
      )}

      {nextStage && (
        <NextStageDates nextStage={nextStage} stageNumber={stageNumber} stageEnd={stageEnd} leagueEnd={leagueEnd} errors={state.errors} />
      )}

      <SubmitButton fullWidth pendingLabel="Closing…" disabled={tooFewWaiting || tooSmall.length > 0}>
        {ends ? `Close Stage ${stageNumber} and end the League` : `Close Stage ${stageNumber} and open Stage ${stageNumber + 1}`}
      </SubmitButton>
    </form>
  );
}
