// For `LeagueStartForm` alone, so not an entry of its own ("use client").
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { DragEndEvent } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { useDragSort } from "@/components/ui/drag-sort";

export interface StartCompetitor {
  teamId: string;
  /** Its Players' names: one in singles, two in doubles. */
  names: string[];
}

export type StartingLadder = ReturnType<typeof useStartingLadder>;

/** A Foursomes ladder: as many Divisions of exactly 4 as `count` fills. */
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
export const toggleId = (teamId: string) => `ladder-${teamId}`;

/**
 * The starting ladder as a manager sorts it, until they confirm it: the Teams in order, cut into Divisions by their
 * sizes, and those left out. Every change keeps focus on what was changed, and says what it did.
 */
export function useStartingLadder({
  competitors,
  proposed,
  foursomes,
}: {
  competitors: StartCompetitor[];
  proposed: number[];
  foursomes: boolean;
}) {
  const [ladder, setLadder] = useState(() => competitors.map((competitor) => competitor.teamId));
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [sizes, setSizes] = useState(proposed);
  const [announcement, setAnnouncement] = useState("");
  // The Team tapped first, waiting for where it goes.
  const [picked, setPicked] = useState<string | null>(null);
  // The control to keep focus on once the list re-renders, and its partner for when it can't go further.
  const refocus = useRef<{ id: string; fallback: string } | null>(null);
  // Its drops start the Divisions' lists afresh (see `drop`).
  const drag = useDragSort({ remountsOnDrop: true });
  const cancelButton = useRef<HTMLButtonElement>(null);

  const nameOf = (teamId: string) => competitors.find((competitor) => competitor.teamId === teamId)?.names.join(" & ") ?? "";
  const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0));
  const divisions = sizes.map((size, index) => ladder.slice(starts[index], starts[index] + size));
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

  /** Escape unpicks. */
  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || pickedAt < 0) return;
    if (event.target === cancelButton.current) cancel();
    else unpick();
  }

  /**
   * Each Division is a list of its own, and dnd kit moves a row between them as it's dragged (dndkit.com, "Multiple
   * sortable lists"). Dropped, the lists as seen are the ladder's order, which the Divisions cut by their sizes,
   * unchanged: so a Team taken into the Division above sends that Division's last one down. A drag that moves a Team
   * lets a pick go, and says where it went. One that ends where it started is a slow tap if the pointer stayed put, and
   * otherwise was given up.
   *
   * Each drop starts the lists afresh (`drag.drops`, their key), so React never meets a row dnd kit moved, or dnd kit a
   * place it counted before.
   */
  function drop(event: DragEndEvent) {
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
      const lists = [...divisions, spare].map((list) => [...list]);
      lists[Number(source.initialGroup)].splice(source.initialIndex, 1);
      lists[Number(source.group)].splice(source.index, 0, teamId);
      const next = lists.flat();
      setPicked(null);
      setLadder(next);
      announceMove(teamId, from, next.indexOf(teamId));
    });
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

  return {
    ladder,
    sizes,
    divisions,
    /** Each Division's first place on the ladder, from 0. */
    starts,
    spare,
    /** How many places the Divisions have: the first spare Player's, from 0. */
    placed,
    leftOut,
    canStart,
    announcement,
    /** The picked Team's place, from 0, or -1. */
    pickedAt,
    drag,
    cancelButton,
    nameOf,
    tap,
    /** Unpicks, saying nothing. */
    letGo: () => setPicked(null),
    cancel,
    escape,
    drop,
    moveLine,
    changeDivisions,
    leaveOut,
    putBack,
  };
}
