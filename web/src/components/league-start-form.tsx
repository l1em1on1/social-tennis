"use client";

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
import { startLeague } from "@/lib/actions/leagues";
import { cx } from "@/lib/cx";
import { formatDates, gamesIn } from "@/lib/league";

/**
 * The manager's Start screen (wireframe M4): the proposed starting ladder, top first, in Divisions of about the
 * League's size (ADR-0031). The manager sorts the Teams as a Social week's list is sorted: drags a Team, or taps it,
 * then taps where it goes, everyone between shifting by one, across a Division's line too, the Divisions keeping their
 * sizes. While one is picked, `PickBar` says so, with Cancel; Escape unpicks. The manager also moves the line between
 * two Divisions to make one a Team bigger; changes how many Divisions there are; and leaves Teams out. Every pair in a
 * Division plays once a Stage, so each Division says how many Games it plays. Nothing is sent until Confirm, which
 * sends the ladder, the Division sizes, who is left out and who is removed, as shown here.
 *
 * A Foursomes ladder is Divisions of exactly 4 Players, with no Bye: there is no line to move or number of Divisions to
 * change. Players below the last full Division are listed apart, with how many to leave out or add, and Confirm waits
 * until the count is a multiple of 4.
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
  /** The proposed Division sizes, top first. */
  divisions: number[];
  /** Doubles Players without a partner: starting removes them. */
  unpaired: { playerId: string; name: string }[];
  waitingRequestCount: number;
  firstStage: { startDate: string; endDate: string };
  foursomes?: boolean;
}) {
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

      <Card title="Starting ladder" aside={!foursomes && <DivisionCount start={start} />}>
        <DragDropProvider sensors={DRAG_SENSORS} plugins={start.drag.plugins} onDragStart={start.drag.start} onDragEnd={start.drop}>
          {start.drag.followPointer}
          <div className="flex flex-col gap-3">
            {ladder.length > 1 && sizes.length > 0 && (
              <p className="flex items-center gap-1 text-sm text-fg-muted">
                <Icon name="grip" className="size-4" /> Drag or tap to sort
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
              <PickBar statusId="ladder-status" cancelRef={start.cancelButton} onCancel={start.cancel} onOtherPick={start.letGo}>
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

      <SubmitButton fullWidth disabled={!canStart} pendingLabel="Starting…">
        Confirm and start
      </SubmitButton>
      <p className="text-sm text-fg-muted">
        {canStart
          ? "Starting makes Stage 1's Games. After that, the ladder only changes as results move people."
          : foursomes
            ? "A Foursomes ladder is Divisions of 4 players, with no one sitting out: it needs a multiple of 4."
            : "A ladder needs at least two on it, and every Division at least two."}
      </p>
    </form>
  );
}

/** How many Divisions there are, with one fewer and one more. */
function DivisionCount({ start: { ladder, sizes, changeDivisions } }: { start: StartingLadder }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        id="divisions-fewer"
        variant="secondary"
        aria-label="Fewer Divisions"
        disabled={sizes.length <= 1}
        onClick={() => changeDivisions(-1)}
        className="px-3"
      >
        −
      </Button>
      <p className="px-1 text-sm">
        {sizes.length} {sizes.length === 1 ? "Division" : "Divisions"}
      </p>
      <Button
        id="divisions-more"
        variant="secondary"
        aria-label="More Divisions"
        disabled={sizes.length >= Math.floor(ladder.length / 2)}
        onClick={() => changeDivisions(1)}
        className="px-3"
      >
        +
      </Button>
    </div>
  );
}

/** A Division, from 0, and the line below it. */
function Division({ start, division, foursomes }: { start: StartingLadder; division: number; foursomes: boolean }) {
  const size = start.sizes[division];
  return (
    <section aria-labelledby={`division-${division + 1}`} className="flex flex-col gap-1">
      <h3 id={`division-${division + 1}`} className="text-sm font-semibold">
        Division {division + 1}{" "}
        <span className="font-normal text-fg-muted">
          {foursomes
            ? "· 4 Players · 3 Games"
            : `· ${size} ${size === 1 ? "Team" : "Teams"} · ${gamesIn(size)} ${gamesIn(size) === 1 ? "Game" : "Games"}`}
        </span>
      </h3>
      <SortedTeams
        key={start.drag.drops}
        start={start}
        label={`Division ${division + 1}`}
        teamIds={start.divisions[division]}
        from={start.starts[division]}
        group={division}
      />
      {division < start.sizes.length - 1 && !foursomes && <DivisionLine start={start} division={division} />}
    </section>
  );
}

/** A list to sort, within it and into the others. */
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
}) {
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

/**
 * A place on the ladder: its number, a grip and who, all one toggle to drag or to tap, as a Social week's list is
 * (`SocialListPlanner`), heard as the name first, then its place; Leave out is its own button beside it.
 */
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
}) {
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
          <span className="sr-only">
            {name}, place {index + 1}
          </span>
        </span>
      </SortToggle>
      <IconButton
        id={`leave-out-${teamId}`}
        icon="personMinus"
        word="Leave out"
        className="w-16"
        label={`Leave out ${name}`}
        onClick={onLeaveOut}
      />
    </li>
  );
}

/**
 * The line below a Division, on one row: arrows move it a Team at a time, its label where the Teams' Leave out sits.
 * The line is a Division's size, not a place on the ladder, so it isn't dragged with the Teams. Neither arrow leaves
 * a Division under two.
 */
function DivisionLine({ start: { sizes, moveLine }, division }: { start: StartingLadder; division: number }) {
  return (
    <div className="flex items-center">
      <span aria-hidden="true" className="mr-2 flex-1 border-t border-dashed border-border-strong" />
      <IconButton
        id={`line-up-${division + 1}`}
        icon="up"
        label={`Move the line between Division ${division + 1} and ${division + 2} up`}
        disabled={sizes[division] <= 2}
        onClick={() => moveLine(division + 1, "up")}
      />
      <IconButton
        id={`line-down-${division + 1}`}
        icon="down"
        label={`Move the line between Division ${division + 1} and ${division + 2} down`}
        disabled={sizes[division + 1] <= 2}
        onClick={() => moveLine(division + 1, "down")}
      />
      <span className="w-16 text-center text-[0.6875rem] whitespace-nowrap text-fg-muted">Move line</span>
    </div>
  );
}

/** Foursomes: the Players below the last full Division of 4, until someone is left out or more join. */
function SparePlayers({ start }: { start: StartingLadder }) {
  const { ladder, spare } = start;
  return (
    <section aria-labelledby="spare" className="flex flex-col gap-1">
      <h3 id="spare" className="text-sm font-semibold">
        Not in a Division{" "}
        <span className="font-normal text-fg-muted">
          · {ladder.length >= 4 ? `leave out ${spare.length}, or add ${4 - spare.length} more` : `add ${4 - spare.length} more`}
        </span>
      </h3>
      <SortedTeams
        key={start.drag.drops}
        start={start}
        label="Not in a Division"
        teamIds={spare}
        from={start.placed}
        group={start.sizes.length}
      />
    </section>
  );
}

/** Too few for a Division: the Teams still on the ladder stay in view, to leave out or add to. */
function TooFewTeams({ start: { ladder, nameOf, leaveOut } }: { start: StartingLadder }) {
  return (
    <section aria-labelledby="too-few" className="flex flex-col gap-1">
      <h3 id="too-few" className="text-sm font-semibold">
        On the ladder <span className="font-normal text-fg-muted">· a Division needs at least two</span>
      </h3>
      <ol aria-label="On the ladder" className="divide-y divide-border">
        {ladder.map((teamId) => (
          <li key={teamId} className="flex items-center justify-between gap-2 py-1">
            <p className="min-w-0 flex-1 font-medium break-words">{nameOf(teamId)}</p>
            <IconButton
              id={`leave-out-${teamId}`}
              icon="personMinus"
              word="Leave out"
              label={`Leave out ${nameOf(teamId)}`}
              onClick={() => leaveOut(teamId)}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}

function LeftOutTeams({ start: { leftOut, nameOf, putBack } }: { start: StartingLadder }) {
  return (
    <section aria-labelledby="left-out" className="flex flex-col gap-1">
      <h3 id="left-out" className="text-sm font-semibold">
        Left out <span className="font-normal text-fg-muted">· in the league, without a place</span>
      </h3>
      <ul aria-label="Left out" className="divide-y divide-border">
        {leftOut.map((teamId) => (
          <li key={teamId} className="flex items-center justify-between gap-2 py-1 text-fg-muted">
            <p className="min-w-0 flex-1 break-words">{nameOf(teamId)}</p>
            <IconButton
              id={`put-back-${teamId}`}
              icon="personPlus"
              word="Put back"
              label={`Put back ${nameOf(teamId)}`}
              onClick={() => putBack(teamId)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What Confirm does beside making the Games: to those left out, those with no partner, and those waiting. */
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
}) {
  return (
    <ul className="flex flex-col gap-2 text-sm">
      <li>
        Stage 1 runs <strong>{formatDates(firstStage.startDate, firstStage.endDate)}</strong>.{" "}
        {foursomes
          ? "Each Division plays 3 games by then, everyone partnering each of the others once."
          : "Everyone in a Division plays everyone else in it once by then."}
      </li>
      {anyLeftOut && <li>Anyone left out stays in the league without a place on the ladder. You can still remove them afterwards.</li>}
      {unpaired.length > 0 && (
        <li className="text-danger">
          Starting removes <strong>{unpaired.map((player) => player.name).join(", ")}</strong> from the league: they have no partner. They
          can ask to join again.
        </li>
      )}
      {waitingRequestCount > 0 && (
        <li>
          {waitingRequestCount === 1 ? "1 join request is" : `${waitingRequestCount} join requests are`} still waiting. They don&apos;t hold
          up the start: they stay as reserves, and anyone you approve later joins without a place on the ladder.
        </li>
      )}
    </ul>
  );
}
