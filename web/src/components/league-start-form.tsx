"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DRAG_SENSORS, SortToggle, useDragSort } from "@/components/ui/drag-sort";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icons";
import { PickBar } from "@/components/ui/pick-bar";
import { SubmitButton } from "@/components/ui/submit-button";
import { startLeague } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { formatDates, gamesIn } from "@/lib/league";

export interface StartCompetitor {
  teamId: string;
  /** Its Players' names: one in singles, two in doubles. */
  names: string[];
}

/** A Foursomes ladder (#14): as many Divisions of exactly 4 as `count` fills. */
const fours = (count: number) => Array.from({ length: Math.floor(count / 4) }, () => 4);

/** `count` split into `divisions` Divisions as evenly as possible, the bigger ones at the bottom. */
function split(count: number, divisions: number): number[] {
  const parts = Math.min(Math.max(divisions, 1), Math.floor(count / 2));
  if (parts < 1) return [];
  return Array.from({ length: parts }, (_, index) => Math.floor(count / parts) + (index >= parts - (count % parts) ? 1 : 0));
}

/** `ids` with the one at `from` moved to `to`, everyone between shifting by one. */
function moved(ids: string[], from: number, to: number) {
  const next = [...ids];
  const [id] = next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

/** A Team's toggle, by its id. */
const toggleId = (teamId: string) => `ladder-${teamId}`;

/**
 * A place on the ladder (#357): its number, a grip and who, all one toggle to drag or to tap, as a Social week's list
 * is (`SocialListPlanner`), heard as the name first, then its place; Leave out is its own button beside it.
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
 * The Manager's Start screen (#7, wireframe M4): the proposed starting ladder,
 * top first, in Divisions of about the League's size (ADR-0031). The Manager
 * sorts the Teams as a Social week's list is sorted (#357, the owner's review of
 * #347): drags a Team, or taps it, then taps where it goes, everyone between
 * shifting by one, across a Division's line too, the Divisions keeping their
 * sizes. While one is picked, `PickBar` says so, with Cancel; Escape unpicks.
 * The Manager also moves the line between two Divisions to make one a Team
 * bigger; changes how many Divisions there are; and leaves Teams out. Every
 * pair in a Division plays once a Stage, so each Division shows its Games.
 * Nothing is sent until Confirm, which sends the ladder, the Division sizes,
 * who is left out and who is removed, as shown here.
 *
 * A Foursomes ladder (#14, wireframe M4) is Divisions of exactly 4 Players,
 * with no Bye: there is no line to move or number of Divisions to change.
 * Players below the last full Division are listed apart, with how many to
 * leave out or add, and Confirm waits until the count is a multiple of 4.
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
  /** Doubles Players without a partner: starting removes them (owner, 2026-11-20). */
  unpaired: { playerId: string; name: string }[];
  waitingRequestCount: number;
  firstStage: { startDate: string; endDate: string };
  /** A Foursomes League: Divisions of exactly 4 Players. */
  foursomes?: boolean;
}) {
  const [ladder, setLadder] = useState(() => competitors.map((competitor) => competitor.teamId));
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [sizes, setSizes] = useState(proposed);
  const [announcement, setAnnouncement] = useState("");
  // The Team tapped first, waiting for where it goes.
  const [picked, setPicked] = useState<string | null>(null);
  // The control to keep focus on once the list re-renders, and its partner for when it can't go further.
  const refocus = useRef<{ id: string; fallback: string } | null>(null);
  // Its drops start the Divisions' lists afresh (see `onDragEnd`).
  const drag = useDragSort({ remountsOnDrop: true });
  const cancelButton = useRef<HTMLButtonElement>(null);

  const nameOf = (teamId: string) => competitors.find((competitor) => competitor.teamId === teamId)?.names.join(" & ") ?? "";
  const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0));
  const divisionOf = (index: number) => starts.filter((start) => start <= index).length;
  const placed = sizes.reduce((sum, size) => sum + size, 0);
  // Foursomes only: Players below the last full Division of 4, to leave out or make up to 4.
  const spare = foursomes ? ladder.slice(placed) : [];
  const canStart = foursomes
    ? ladder.length >= 4 && spare.length === 0
    : ladder.length >= 2 && sizes.length > 0 && sizes.every((size) => size >= 2);
  const resize = (count: number) => (foursomes ? fours(count) : split(count, sizes.length || 1));
  // A Team left out since can't be moved: as if nothing were picked.
  const pickedAt = picked === null ? -1 : ladder.indexOf(picked);

  useEffect(() => {
    if (!refocus.current) return;
    const { id, fallback } = refocus.current;
    refocus.current = null;
    const control = document.getElementById(id) as HTMLButtonElement | null;
    (control && !control.disabled ? control : document.getElementById(fallback))?.focus();
  }, [ladder, sizes, leftOut, drag.drops]);

  /** Says where a Team went: its place, and its Division, which the Divisions' sizes, unchanged by a move, decide. */
  function announceMove(teamId: string, from: number, to: number) {
    const where = to >= placed ? "not in a Division" : `Division ${divisionOf(to)}`;
    setAnnouncement(`${nameOf(teamId)} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${where}.`);
  }

  function unpick() {
    setPicked(null);
    setAnnouncement("Nothing picked.");
  }

  /**
   * A tap on a Team: picks it, or, with one picked, moves that one to the place tapped, everyone between shifting by
   * one; the picked one again unpicks it. Focus follows the Team moved, which React may have moved to another list.
   */
  function tap(index: number) {
    const teamId = ladder[index];
    if (pickedAt === index) {
      unpick();
    } else if (pickedAt >= 0) {
      const mover = ladder[pickedAt];
      setPicked(null);
      refocus.current = { id: toggleId(mover), fallback: toggleId(mover) };
      setLadder(moved(ladder, pickedAt, index));
      announceMove(mover, pickedAt, index);
    } else {
      setPicked(teamId);
      setAnnouncement(`${nameOf(teamId)} picked, at place ${index + 1}. Now tap where they go.`);
    }
  }

  /** The bar's Cancel: unpicks, and puts focus back on the Team that was picked, since the bar, and its button, go. */
  function cancel() {
    const id = pickedAt >= 0 ? toggleId(ladder[pickedAt]) : null;
    unpick();
    if (id) document.getElementById(id)?.focus();
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || pickedAt < 0) return;
    if (event.target === cancelButton.current) cancel();
    else unpick();
  }

  /** Moves the line under Division `division` (1-based) a Team up or down. */
  function moveLine(division: number, direction: "up" | "down") {
    const next = [...sizes];
    next[division - 1] += direction === "down" ? 1 : -1;
    next[division] += direction === "down" ? -1 : 1;
    refocus.current = { id: `line-${direction}-${division}`, fallback: `line-${direction === "up" ? "down" : "up"}-${division}` };
    setSizes(next);
    setAnnouncement(`Division ${division} now has ${next[division - 1]}, Division ${division + 1} has ${next[division]}.`);
  }

  function changeDivisions(by: 1 | -1) {
    const next = split(ladder.length, sizes.length + by);
    refocus.current = { id: by > 0 ? "divisions-more" : "divisions-fewer", fallback: by > 0 ? "divisions-fewer" : "divisions-more" };
    setSizes(next);
    setAnnouncement(`${next.length} ${next.length === 1 ? "Division" : "Divisions"}: ${next.join(", ")}.`);
  }

  // Taking a Team off the ladder or putting one back re-splits it into the same number of Divisions.
  function leaveOut(teamId: string) {
    const next = ladder.filter((id) => id !== teamId);
    // Its row leaves the ladder: focus follows it to its Put back button.
    refocus.current = { id: `put-back-${teamId}`, fallback: `put-back-${teamId}` };
    // Put back later, it isn't still picked.
    if (picked === teamId) setPicked(null);
    setLadder(next);
    setLeftOut([...leftOut, teamId]);
    setSizes(resize(next.length));
    setAnnouncement(`${nameOf(teamId)} left out.`);
  }

  function putBack(teamId: string) {
    const next = [...ladder, teamId];
    // Back at the bottom of the ladder: focus follows it there, to its toggle, or to
    // Leave out when the ladder is still too short for a Division (nothing to sort).
    refocus.current = { id: toggleId(teamId), fallback: `leave-out-${teamId}` };
    setLadder(next);
    setLeftOut(leftOut.filter((id) => id !== teamId));
    setSizes(resize(next.length));
    setAnnouncement(`${nameOf(teamId)} put back, at the bottom of the ladder.`);
  }

  /** A place on the ladder: by its place on the whole ladder, and in its list. */
  const row = (teamId: string, index: number, group: number, at: number) => (
    <LadderRow
      key={teamId}
      teamId={teamId}
      name={nameOf(teamId)}
      index={index}
      group={group}
      at={at}
      picked={index === pickedAt}
      onTap={() => !drag.dragging() && tap(index)}
      onLeaveOut={() => leaveOut(teamId)}
    />
  );

  return (
    // Escape unpicks, wherever focus is in the form, the pinned bar's Cancel too.
    <form action={startLeague} className="flex flex-col gap-4" onKeyDown={escape}>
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

      {/* A card, its title on the court with the number of Divisions beside it (#254). */}
      <Card
        title="Starting ladder"
        aside={
          foursomes ? undefined : (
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
          )
        }
      >
        <DragDropProvider
          sensors={DRAG_SENSORS}
          plugins={drag.plugins}
          onDragStart={drag.start}
          // Each Division is a list of its own, and dnd kit moves a row between them as it's dragged (dndkit.com,
          // "Multiple sortable lists"). Dropped, the lists as seen are the ladder's order, which the Divisions cut by
          // their sizes, unchanged: so a Team taken into the Division above sends that Division's last one down. A drag
          // that moves a Team lets a pick go, and says where it went. One that ends where it started is a slow tap if
          // the pointer stayed put, and otherwise was given up (#349 review).
          // Each drop starts the lists afresh (`drag.drops`, their key), so React never meets a row dnd kit moved, or
          // dnd kit a place it counted before.
          onDragEnd={(event) =>
            drag.drop(event, (slowTap) => {
              const { source } = event.operation;
              if (event.canceled || !isSortable(source)) return;
              const teamId = String(source.id);
              const from = ladder.indexOf(teamId);
              // Focus stays on the Team, in its list started afresh.
              refocus.current = { id: toggleId(teamId), fallback: toggleId(teamId) };
              if (source.initialGroup === source.group && source.initialIndex === source.index) {
                if (slowTap) tap(from);
                return;
              }
              const lists = [...sizes.map((size, division) => ladder.slice(starts[division], starts[division] + size)), spare];
              lists[Number(source.initialGroup)].splice(source.initialIndex, 1);
              lists[Number(source.group)].splice(source.index, 0, teamId);
              const next = lists.flat();
              setPicked(null);
              setLadder(next);
              announceMove(teamId, from, next.indexOf(teamId));
            })
          }
        >
          {drag.followPointer}
          <div className="flex flex-col gap-3">
            {ladder.length > 1 && sizes.length > 0 && (
              <p className="flex items-center gap-1 text-sm text-fg-muted">
                <Icon name="grip" className="size-4" /> Drag or tap to sort
              </p>
            )}
            {sizes.map((size, division) => (
              <section key={division} aria-labelledby={`division-${division + 1}`} className="flex flex-col gap-1">
                <h3 id={`division-${division + 1}`} className="text-sm font-semibold">
                  Division {division + 1}{" "}
                  <span className="font-normal text-fg-muted">
                    {foursomes
                      ? "· 4 Players · 3 Games"
                      : `· ${size} ${size === 1 ? "Team" : "Teams"} · ${gamesIn(size)} ${gamesIn(size) === 1 ? "Game" : "Games"}`}
                  </span>
                </h3>
                <ol key={drag.drops} aria-label={`Division ${division + 1}`} className="divide-y divide-border">
                  {ladder
                    .slice(starts[division], starts[division] + size)
                    .map((teamId, offset) => row(teamId, starts[division] + offset, division, offset))}
                </ol>
                {division < sizes.length - 1 && !foursomes && (
                  // The line between two Divisions, on one row: arrows move it a Team at a time, its label
                  // where the Teams' Leave out sits. It's no Team, so it isn't dragged (#357, "Choices to check").
                  <div className="flex items-center">
                    <span aria-hidden="true" className="mr-2 flex-1 border-t border-dashed border-border-strong" />
                    <IconButton
                      id={`line-up-${division + 1}`}
                      icon="up"
                      label={`Move the line between Division ${division + 1} and ${division + 2} up`}
                      disabled={size <= 2}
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
                )}
              </section>
            ))}

            {spare.length > 0 && (
              // Foursomes: below the last full Division of 4, until someone is left out or more join.
              <section aria-labelledby="spare" className="flex flex-col gap-1">
                <h3 id="spare" className="text-sm font-semibold">
                  Not in a Division{" "}
                  <span className="font-normal text-fg-muted">
                    · {ladder.length >= 4 ? `leave out ${spare.length}, or add ${4 - spare.length} more` : `add ${4 - spare.length} more`}
                  </span>
                </h3>
                <ol key={drag.drops} aria-label="Not in a Division" className="divide-y divide-border">
                  {spare.map((teamId, offset) => row(teamId, placed + offset, sizes.length, offset))}
                </ol>
              </section>
            )}

            {sizes.length === 0 && ladder.length > 0 && !foursomes && (
              // Too few for a Division: the Teams still on the ladder stay in view, to leave out or add to.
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
            )}

            {leftOut.length > 0 && (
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
            )}
            <p id="ladder-status" role="status" className="sr-only">
              {announcement}
            </p>
            {pickedAt >= 0 && (
              <PickBar statusId="ladder-status" cancelRef={cancelButton} onCancel={cancel} onOtherPick={() => setPicked(null)}>
                {announcement}
              </PickBar>
            )}
          </div>
        </DragDropProvider>
      </Card>

      <ul className="flex flex-col gap-2 text-sm">
        <li>
          Stage 1 runs <strong>{formatDates(firstStage.startDate, firstStage.endDate)}</strong>.{" "}
          {foursomes
            ? "Each Division plays 3 games by then, everyone partnering each of the others once."
            : "Everyone in a Division plays everyone else in it once by then."}
        </li>
        {leftOut.length > 0 && (
          <li>Anyone left out stays in the league without a place on the ladder. You can still remove them afterwards.</li>
        )}
        {unpaired.length > 0 && (
          <li className="text-danger">
            Starting removes <strong>{unpaired.map((player) => player.name).join(", ")}</strong> from the league: they have no partner. They
            can ask to join again.
          </li>
        )}
        {waitingRequestCount > 0 && (
          <li>
            {waitingRequestCount === 1 ? "1 join request is" : `${waitingRequestCount} join requests are`} still waiting. They don&apos;t
            hold up the start: they stay as reserves, and anyone you approve later joins without a place on the ladder.
          </li>
        )}
      </ul>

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
