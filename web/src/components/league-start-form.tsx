"use client";
import { leagueStartWords } from "@/words/league-start";

import type { ReactNode } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DRAG_SENSORS, SortToggle } from "@/components/ui/drag-sort";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { PickBar } from "@/components/ui/pick-bar";
import { SubmitButton } from "@/components/ui/submit-button";
import { type StartCompetitor, type StartingLadder, toggleId, useStartingLadder } from "@/components/use-starting-ladder";
import { Section } from "@/components/ui/section";
import { startLeague } from "@/lib/actions/leagues";
import { cx } from "@/lib/cx";
import { formatDates } from "@/lib/dates";
import { gamesIn } from "@/lib/league";

/**
 * Nothing is sent until Confirm, which sends the ladder, the Division sizes,
 * who is left out and who is removed, as shown here. A Foursomes ladder is
 * Divisions of exactly 4, with no Bye: there is no line to move or number of
 * Divisions to change, and Confirm waits until the count is a multiple of 4.
 */
export function LeagueStartForm({
  leagueId,
  competitors,
  divisions: proposed,
  unpaired,
  waitingRequestCount,
  firstStage,
  foursomes = false,
}: {
  leagueId: string;
  competitors: StartCompetitor[];
  /** Top first. */
  divisions: number[];
  /** Starting removes them. */
  unpaired: { playerId: string; name: string }[];
  waitingRequestCount: number;
  firstStage: { startDate: string; endDate: string };
  foursomes?: boolean;
}): ReactNode {
  const start = useStartingLadder({ competitors, proposed, foursomes });
  const { ladder, sizes, leftOut, canStart } = start;
  return (
    // Escape unpicks, wherever focus is in the form, the pinned bar's Cancel too.
    <form action={startLeague} className="flex flex-col gap-4" onKeyDown={start.escape}>
      <input type="hidden" name="leagueId" value={leagueId} />
      {ladder.map((teamId) => (
        <input key={teamId} type="hidden" name="ladder" value={teamId} />
      ))}
      {sizes.map((size, index) => (
        <input key={index} type="hidden" name="divisions" value={size} />
      ))}
      {leftOut.map((teamId) => (
        <input key={teamId} type="hidden" name="leftOut" value={teamId} />
      ))}
      {unpaired.map((player) => (
        <input key={player.playerId} type="hidden" name="removed" value={player.playerId} />
      ))}

      <Card title={leagueStartWords.ladder} aside={!foursomes && <DivisionCount start={start} />}>
        <DragDropProvider sensors={DRAG_SENSORS} plugins={start.drag.plugins} onDragStart={start.drag.start} onDragEnd={start.drop}>
          {start.drag.followPointer}
          <div className="flex flex-col gap-3">
            {ladder.length > 1 && sizes.length > 0 && (
              <p className="flex items-center gap-1 text-sm text-fg-muted">
                <Icon name="grip" className="size-4" /> {leagueStartWords.sort}
              </p>
            )}
            {sizes.map((_, division) => (
              <Division key={division} start={start} division={division} foursomes={foursomes} />
            ))}
            {start.spare.length > 0 && <SparePlayers start={start} />}
            {sizes.length === 0 && ladder.length > 0 && !foursomes && <TooFewTeams start={start} />}
            {leftOut.length > 0 && <LeftOutTeams start={start} />}
            <p id="ladder-status" role="status" className="sr-only">
              {start.announcement}
            </p>
            {start.pickedAt >= 0 && (
              <PickBar statusId="ladder-status" {...start.pickBar}>
                {start.announcement}
              </PickBar>
            )}
          </div>
        </DragDropProvider>
      </Card>

      <WhatStartingDoes
        firstStage={firstStage}
        foursomes={foursomes}
        anyLeftOut={leftOut.length > 0}
        unpaired={unpaired}
        waitingRequestCount={waitingRequestCount}
      />

      <SubmitButton fullWidth disabled={!canStart} pendingLabel={leagueStartWords.starting}>
        {leagueStartWords.submit}
      </SubmitButton>
      <p className="text-sm text-fg-muted">
        {canStart ? leagueStartWords.ready : foursomes ? leagueStartWords.foursomesMinimum : leagueStartWords.minimum}
      </p>
    </form>
  );
}

function DivisionCount({ start: { ladder, sizes, changeDivisions } }: { start: StartingLadder }): ReactNode {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        id="divisions-fewer"
        variant="secondary"
        aria-label={leagueStartWords.fewer}
        disabled={sizes.length <= 1}
        onClick={() => changeDivisions(-1)}
        className="px-3"
      >
        −
      </Button>
      <p className="px-1 text-sm">
        {sizes.length} {sizes.length === 1 ? leagueStartWords.division : leagueStartWords.divisions}
      </p>
      <Button
        id="divisions-more"
        variant="secondary"
        aria-label={leagueStartWords.more}
        disabled={sizes.length >= Math.floor(ladder.length / 2)}
        onClick={() => changeDivisions(1)}
        className="px-3"
      >
        +
      </Button>
    </div>
  );
}

function Division({ start, division, foursomes }: { start: StartingLadder; division: number; foursomes: boolean }): ReactNode {
  const size = start.sizes[division];
  return (
    <Section
      id={`division-${division + 1}`}
      title={leagueStartWords.divisionName(division + 1)}
      note={
        foursomes
          ? leagueStartWords.foursomesSize
          : `${size} ${size === 1 ? leagueStartWords.team : leagueStartWords.teams} · ${gamesIn(size)} ${gamesIn(size) === 1 ? leagueStartWords.game : leagueStartWords.games}`
      }
    >
      <SortedTeams
        key={start.drag.drops}
        start={start}
        label={leagueStartWords.divisionName(division + 1)}
        teamIds={start.divisions[division]}
        from={start.starts[division]}
        group={division}
      />
      {division < start.sizes.length - 1 && !foursomes && <DivisionLine start={start} division={division} />}
    </Section>
  );
}

function SortedTeams({
  start,
  label,
  teamIds,
  from,
  group,
}: {
  start: StartingLadder;
  label: string;
  teamIds: string[];
  /** The first one's place on the whole ladder, from 0. */
  from: number;
  group: number;
}): ReactNode {
  return (
    <ol aria-label={label} className="divide-y divide-border">
      {teamIds.map((teamId, at) => (
        <LadderRow
          key={teamId}
          teamId={teamId}
          name={start.nameOf(teamId)}
          index={from + at}
          group={group}
          at={at}
          picked={from + at === start.pickedAt}
          onTap={() => !start.drag.dragging() && start.tap(from + at)}
          onLeaveOut={() => start.leaveOut(teamId)}
        />
      ))}
    </ol>
  );
}

function LadderRow({
  teamId,
  name,
  index,
  group,
  at,
  picked,
  onTap,
  onLeaveOut,
}: {
  teamId: string;
  name: string;
  /** Its place on the whole ladder, from 0. */
  index: number;
  /** Its list, to drag within and between: a Division, from 0, or the Players below them. */
  group: number;
  /** Its place in its list, from 0. */
  at: number;
  picked: boolean;
  onTap: () => void;
  onLeaveOut: () => void;
}): ReactNode {
  const { ref, handleRef, isDragging } = useSortable({ id: teamId, index: at, group });
  return (
    <li ref={ref} className={cx("flex items-center gap-1 py-1", isDragging && "rounded-md bg-surface shadow-card")}>
      <SortToggle id={toggleId(teamId)} handleRef={handleRef} picked={picked} onTap={onTap}>
        <span aria-hidden="true" className="w-6 shrink-0 text-right text-sm text-fg-muted tabular-nums group-aria-pressed:text-ball-fg">
          {index + 1}
        </span>
        <Icon name="grip" className="size-4 text-fg-muted group-aria-pressed:text-ball-fg" />
        <span className="min-w-0 flex-1 pl-1 font-medium break-words">
          {/* Heard in one piece: a name and a hidden ", place 3" beside it would be heard with a gap between. */}
          <span aria-hidden="true">{name}</span>
          <span className="sr-only">{leagueStartWords.place({ name, place: index + 1 })}</span>
        </span>
      </SortToggle>
      <IconButton
        id={`leave-out-${teamId}`}
        icon="personMinus"
        word={leagueStartWords.leave}
        className="w-16"
        label={leagueStartWords.leaveNamed(name)}
        onClick={onLeaveOut}
      />
    </li>
  );
}

/**
 * The line is a Division's size, not a place on the ladder, so it isn't dragged
 * with the Teams. Neither arrow leaves a Division under two.
 */
function DivisionLine({ start: { sizes, moveLine }, division }: { start: StartingLadder; division: number }): ReactNode {
  return (
    <div className="flex items-center">
      <span aria-hidden="true" className="mr-2 flex-1 border-t border-dashed border-border-strong" />
      <IconButton
        id={`line-up-${division + 1}`}
        icon="up"
        label={leagueStartWords.lineUp(division)}
        disabled={sizes[division] <= 2}
        onClick={() => moveLine(division + 1, "up")}
      />
      <IconButton
        id={`line-down-${division + 1}`}
        icon="down"
        label={leagueStartWords.lineDown(division)}
        disabled={sizes[division + 1] <= 2}
        onClick={() => moveLine(division + 1, "down")}
      />
      <span className="w-16 text-center text-[0.6875rem] whitespace-nowrap text-fg-muted">{leagueStartWords.moveLine}</span>
    </div>
  );
}

function SparePlayers({ start }: { start: StartingLadder }): ReactNode {
  const { ladder, spare } = start;
  return (
    <Section
      id="spare"
      title={leagueStartWords.unplaced}
      note={ladder.length >= 4 ? leagueStartWords.spare(spare.length) : leagueStartWords.add(spare.length)}
    >
      <SortedTeams
        key={start.drag.drops}
        start={start}
        label={leagueStartWords.unplaced}
        teamIds={spare}
        from={start.placed}
        group={start.sizes.length}
      />
    </Section>
  );
}

function TooFewTeams({ start: { ladder, nameOf, leaveOut } }: { start: StartingLadder }): ReactNode {
  return (
    <Section id="too-few" title={leagueStartWords.onLadder} note={leagueStartWords.tooFew}>
      <ol aria-label={leagueStartWords.onLadder} className="divide-y divide-border">
        {ladder.map((teamId) => (
          <li key={teamId} className="flex items-center justify-between gap-2 py-1">
            <p className="min-w-0 flex-1 font-medium break-words">{nameOf(teamId)}</p>
            <IconButton
              id={`leave-out-${teamId}`}
              icon="personMinus"
              word={leagueStartWords.leave}
              label={leagueStartWords.leaveNamed(nameOf(teamId))}
              onClick={() => leaveOut(teamId)}
            />
          </li>
        ))}
      </ol>
    </Section>
  );
}

function LeftOutTeams({ start: { leftOut, nameOf, putBack } }: { start: StartingLadder }): ReactNode {
  return (
    <Section id="left-out" title={leagueStartWords.leftOut} note={leagueStartWords.leftOutHint}>
      <ul aria-label={leagueStartWords.leftOut} className="divide-y divide-border">
        {leftOut.map((teamId) => (
          <li key={teamId} className="flex items-center justify-between gap-2 py-1 text-fg-muted">
            <p className="min-w-0 flex-1 break-words">{nameOf(teamId)}</p>
            <IconButton
              id={`put-back-${teamId}`}
              icon="personPlus"
              word={leagueStartWords.restore}
              label={leagueStartWords.restoreNamed(nameOf(teamId))}
              onClick={() => putBack(teamId)}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function WhatStartingDoes({
  firstStage,
  foursomes,
  anyLeftOut,
  unpaired,
  waitingRequestCount,
}: {
  firstStage: { startDate: string; endDate: string };
  foursomes: boolean;
  anyLeftOut: boolean;
  unpaired: { name: string }[];
  waitingRequestCount: number;
}): ReactNode {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      <li>
        {leagueStartWords.stageDates}
        <strong>{formatDates(firstStage.startDate, firstStage.endDate)}</strong>.{" "}
        {foursomes ? leagueStartWords.foursomesGames : leagueStartWords.divisionGames}
      </li>
      {anyLeftOut && <li>{leagueStartWords.leftOutHelp}</li>}
      {unpaired.length > 0 && (
        <li className="text-danger">
          {leagueStartWords.removes}
          <strong>{unpaired.map((player) => player.name).join(", ")}</strong>
          {leagueStartWords.unpaired}
        </li>
      )}
      {waitingRequestCount > 0 && (
        <li>
          {waitingRequestCount === 1 ? leagueStartWords.oneRequest : leagueStartWords.requests(waitingRequestCount)}
          {leagueStartWords.waiting}
        </li>
      )}
    </ul>
  );
}
