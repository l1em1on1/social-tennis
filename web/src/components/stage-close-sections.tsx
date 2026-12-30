import { stageCloseWords } from "@/words/stage-close";
import { useState, type ReactNode } from "react";
import { DivisionMark } from "@/components/division-mark";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import type { CloseStageState } from "@/lib/actions/leagues";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";

interface CloseTeam {
  teamId: string;
  name: string;
  rank: number;
  /** "2–1, +5", or "5 pts, 2–1, +5" where points rank. */
  record: string;
  /**
   * It leaves at the close, from the place it would have moved to, so nobody
   * else moves for it.
   */
  withdrawn: boolean;
}

export interface CloseDivision {
  number: number;
  /** In Standings order, ties in ladder order. */
  teams: CloseTeam[];
  /** Ties that decide who moves, by Team id. */
  ties: string[][];
}

export interface NamedTeam {
  teamId: string;
  name: string;
}

export function CloseDivisionCard({
  division,
  order,
  onSwap,
  nextDivisionOf,
  replaced,
}: {
  division: CloseDivision;
  /** By Team id. */
  order: string[];
  onSwap: (at: number, by: -1 | 1) => void;
  /** None at the League's last close, when nobody moves. */
  nextDivisionOf: ((teamId: string) => number) | undefined;
  replaced: (teamId: string) => boolean;
}): ReactNode {
  const teams = new Map(division.teams.map((team) => [team.teamId, team]));
  const tieOf = (teamId: string): string[] | undefined => division.ties.find((tie) => tie.includes(teamId));
  return (
    <Card title={stageCloseWords.division(division.number)} aria-label={stageCloseWords.division(division.number)}>
      <ol aria-label={stageCloseWords.order(division.number)} className="flex flex-col divide-y divide-border">
        {order.map((teamId, at) => {
          const team = teams.get(teamId)!;
          const tie = tieOf(teamId);
          // ▲ ▼ only within a tie: the rest of the order is the Standings'.
          const canUp = tie !== undefined && at > 0 && tie.includes(order[at - 1]);
          const canDown = tie !== undefined && at < order.length - 1 && tie.includes(order[at + 1]);
          return (
            <li key={teamId} className={cx("flex items-center justify-between gap-2 py-1.5 text-sm", tie && "-mx-2 bg-warning-muted px-2")}>
              <span className="min-w-0 break-words">
                <span className="text-fg-muted">{at + 1}.</span> <span className="font-medium">{team.name}</span>{" "}
                <span className="text-fg-muted">· {team.record}</span>
                {tie && <span className="sr-only">{stageCloseWords.tied}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {nextDivisionOf &&
                  (team.withdrawn ? (
                    <span className="whitespace-nowrap text-fg-muted">
                      {replaced(teamId) ? stageCloseWords.replaced : stageCloseWords.leaves}
                    </span>
                  ) : (
                    destination(division.number, nextDivisionOf(teamId))
                  ))}
                {tie && (
                  <>
                    <IconButton icon="up" label={stageCloseWords.up(team.name)} disabled={!canUp} onClick={() => onSwap(at, -1)} />
                    <IconButton icon="down" label={stageCloseWords.down(team.name)} disabled={!canDown} onClick={() => onSwap(at, 1)} />
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {division.ties.length > 0 && <p className="mt-2 text-xs text-fg-muted">{stageCloseWords.ties}</p>}
    </Card>
  );
}

function destination(from: number, to: number): ReactNode {
  if (to !== from) {
    return (
      <span className={cx("inline-flex items-center gap-1 font-semibold whitespace-nowrap", to < from ? "text-success" : "text-danger")}>
        {to < from ? "▲" : "▼"}
        {stageCloseWords.to}
        <DivisionMark division={to} />
      </span>
    );
  }
  return <span className="whitespace-nowrap text-fg-muted">{stageCloseWords.stays}</span>;
}

export function WithdrawnPlaces({
  withdrawn,
  replaceable,
  replacements,
  joining,
  onReplace,
  nextDivisionOf,
  nextStageNumber,
  foursomes,
  children,
}: {
  withdrawn: CloseTeam[];
  replaceable: NamedTeam[];
  replacements: Record<string, string>;
  joining: string[];
  /** With "" for nobody. */
  onReplace: (withdrawnId: string, teamId: string) => void;
  nextDivisionOf: (teamId: string) => number;
  nextStageNumber: number;
  foursomes: boolean;
  /** What stops the close. */
  children: ReactNode;
}): ReactNode {
  const nameOf = (teamId: string): string => replaceable.find((team) => team.teamId === teamId)?.name ?? "";
  // A Team takes one place: not two withdrawn Teams' places, and not a place and a joiner's too. The API's close refuses
  // it too (`StageClose.CloseAsync`): change one, change the other.
  const canReplace = (teamId: string, forTeam: string): boolean =>
    !joining.includes(teamId) && !Object.entries(replacements).some(([withdrawnId, id]) => id === teamId && withdrawnId !== forTeam);
  return (
    <fieldset className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <legend className="px-1 text-base font-semibold">{foursomes ? stageCloseWords.playerPlaces : stageCloseWords.teamPlaces}</legend>
      {children}
      <p className="text-sm text-fg-muted">{foursomes ? stageCloseWords.playerHint : stageCloseWords.teamHint}</p>
      {withdrawn.map((team) => {
        const to = nextDivisionOf(team.teamId);
        const chosen = replacements[team.teamId];
        return (
          <Field
            key={team.teamId}
            id={`replace-${team.teamId}`}
            label={stageCloseWords.place(team.name)}
            hint={chosen ? stageCloseWords.chosen({ name: nameOf(chosen), nextStageNumber, to }) : stageCloseWords.destination(to)}
          >
            {(control) => (
              <Select
                {...control}
                value={chosen ?? ""}
                required={foursomes}
                onChange={(event) => onReplace(team.teamId, event.target.value)}
              >
                <option value="">{foursomes ? stageCloseWords.pick : stageCloseWords.nobodyChosen}</option>
                {replaceable.map((candidate) => (
                  <option key={candidate.teamId} value={candidate.teamId} disabled={!canReplace(candidate.teamId, team.teamId)}>
                    {candidate.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        );
      })}
    </fieldset>
  );
}

export function JoiningTeams({
  waiting,
  joining,
  taken,
  onChange,
  nextStageNumber,
  lastDivision,
}: {
  waiting: NamedTeam[];
  joining: string[];
  /** Already taking a withdrawn Team's place. */
  taken: string[];
  onChange: (joining: string[]) => void;
  nextStageNumber: number;
  lastDivision: number;
}): ReactNode {
  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
      <legend className="px-1 text-base font-semibold">{stageCloseWords.waiting}</legend>
      <p className="text-sm text-fg-muted">
        {stageCloseWords.ticked}
        {nextStageNumber}
        {stageCloseWords.bottom}
        {lastDivision}.
      </p>
      {waiting.map((team) => (
        <label key={team.teamId} className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={joining.includes(team.teamId)}
            // Taking a withdrawn Team's place, it isn't also joining at the bottom.
            disabled={taken.includes(team.teamId)}
            onChange={(event) => onChange(event.target.checked ? [...joining, team.teamId] : joining.filter((id) => id !== team.teamId))}
          />
          {team.name}
        </label>
      ))}
    </fieldset>
  );
}

export function NextStageDates({
  nextStage,
  stageNumber,
  stageEnd,
  leagueEnd,
  errors,
}: {
  nextStage: { startDate: string; endDate: string };
  stageNumber: number;
  stageEnd: string;
  leagueEnd: string;
  errors: CloseStageState["errors"];
}): ReactNode {
  // Controlled, so a refusal keeps what the Manager typed: React resets a form's uncontrolled fields when its action
  // finishes, and the next close would otherwise use the proposal unseen.
  const [startDate, setStartDate] = useState(nextStage.startDate);
  const [endDate, setEndDate] = useState(nextStage.endDate);
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <h2 className="text-base font-semibold">
        {stageCloseWords.stage}
        {stageNumber + 1}
      </h2>
      <Field
        id="nextStartDate"
        label={stageCloseWords.starts}
        hint={stageCloseWords.startHint({ stageNumber, end: formatDate(stageEnd) })}
        error={errors.nextStartDate?.join(" ")}
      >
        {(control) => (
          <Input
            {...control}
            type="date"
            name="nextStartDate"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            required
          />
        )}
      </Field>
      <Field
        id="nextEndDate"
        label={stageCloseWords.end}
        hint={stageCloseWords.endHint(formatDate(leagueEnd))}
        error={errors.nextEndDate?.join(" ")}
      >
        {(control) => (
          <Input
            {...control}
            type="date"
            name="nextEndDate"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            max={leagueEnd}
            required
          />
        )}
      </Field>
    </div>
  );
}
