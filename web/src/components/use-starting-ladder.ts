// For `LeagueStartForm` alone, so not an entry of its own ("use client").
import { useEffect, useRef, useState } from "react";
import type { DragEndEvent } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { type DragSort, useDragSort } from "@/components/ui/drag-sort";
import { type TapPick, usePick } from "@/components/ui/pick-bar";

export interface StartCompetitor {
  teamId: string;
  /** Its Players' names: one in singles, two in doubles. */
  names: string[];
}

/** The starting ladder as it stands, and what changes it. */
export interface StartingLadder {
  /** The Teams in order, by id. */
  ladder: string[];
  /** Each Division's size, top first. */
  sizes: number[];
  /** The Teams in each Division. */
  divisions: string[][];
  /** Each Division's first place on the ladder, from 0. */
  starts: number[];
  /** Foursomes: the Teams at the bottom that don't fill a Division. */
  spare: string[];
  /** How many places the Divisions have: the first spare Player's, from 0. */
  placed: number;
  leftOut: string[];
  canStart: boolean;
  /** What the last change did, for the page's status line. */
  announcement: string;
  /** The picked Team's place, from 0, or -1. */
  pickedAt: number;
  drag: DragSort;
  /** Escape unpicks, for the form's `onKeyDown`. */
  escape: TapPick<string>["escape"];
  /** The pinned bar's Cancel, and its letting go when another bar shows. */
  pickBar: TapPick<string>["bar"];
  nameOf: (teamId: string) => string;
  tap: (index: number) => void;
  drop: (event: DragEndEvent) => void;
  moveLine: (division: number, direction: "up" | "down") => void;
  changeDivisions: (by: 1 | -1) => void;
  leaveOut: (teamId: string) => void;
  putBack: (teamId: string) => void;
}

/** A Foursomes ladder: as many Divisions of exactly 4 as `count` fills. */
const fours = (count: number): number[] => Array.from({ length: Math.floor(count / 4) }, () => 4);

/** `count` split into `divisions` Divisions as evenly as possible, the bigger ones at the bottom. */
function split(count: number, divisions: number): number[] {
  const parts = Math.min(Math.max(divisions, 1), Math.floor(count / 2));
  if (parts < 1) return [];
  return Array.from({ length: parts }, (_, index) => Math.floor(count / parts) + (index >= parts - (count % parts) ? 1 : 0));
}

/** `ids` with the one at `from` moved to `to`, everyone between shifting by one. */
function moved(ids: string[], from: number, to: number): string[] {
  const next = [...ids];
  const [id] = next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

/** The id of the button that picks a Team, for focus to go back to. */
export const toggleId = (teamId: string): string => `ladder-${teamId}`;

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
}): StartingLadder {
  const [ladder, setLadder] = useState(() => competitors.map((competitor) => competitor.teamId));
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [sizes, setSizes] = useState(proposed);
  const [announcement, setAnnouncement] = useState("");
  // The Team tapped first, waiting for where it goes. One left out since can't be moved: as if nothing were picked.
  const pick = usePick<string>({ say: setAnnouncement, toggleOf: (teamId) => (ladder.includes(teamId) ? toggleId(teamId) : null) });
  // The control to keep focus on once the list re-renders, and its partner for when it can't go further.
  const refocus = useRef<{ id: string; fallback: string } | null>(null);
  // Its drops start the Divisions' lists afresh (see `drop`).
  const drag = useDragSort({ remountsOnDrop: true });

  /** The Team's Players, as one name: "Ann & Bob". */
  const nameOf = (teamId: string): string => competitors.find((competitor) => competitor.teamId === teamId)?.names.join(" & ") ?? "";
  const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0));
  const divisions = sizes.map((size, index) => ladder.slice(starts[index], starts[index] + size));
  /** The Division a place on the ladder is in, from 1. */
  const divisionOf = (index: number): number => starts.filter((start) => start <= index).length;
  const placed = sizes.reduce((sum, size) => sum + size, 0);
  // Foursomes only: Players below the last full Division of 4, to leave out or make up to 4.
  const spare = foursomes ? ladder.slice(placed) : [];
  const canStart = foursomes
    ? ladder.length >= 4 && spare.length === 0
    : ladder.length >= 2 && sizes.length > 0 && sizes.every((size) => size >= 2);
  /** The Divisions for this many Teams: in fours for Foursomes, else as many Divisions as now. */
  const resize = (count: number): number[] => (foursomes ? fours(count) : split(count, sizes.length || 1));
  const pickedAt = pick.picked === null ? -1 : ladder.indexOf(pick.picked);

  useEffect(() => {
    if (!refocus.current) return;
    const { id, fallback } = refocus.current;
    refocus.current = null;
    const control = document.getElementById(id) as HTMLButtonElement | null;
    (control && !control.disabled ? control : document.getElementById(fallback))?.focus();
  }, [ladder, sizes, leftOut, drag.drops]);

  /** Says where a Team went: its place, and its Division, which the Divisions' sizes, unchanged by a move, decide. */
  function announceMove(teamId: string, from: number, to: number): void {
    const where = to >= placed ? "not in a Division" : `Division ${divisionOf(to)}`;
    setAnnouncement(`${nameOf(teamId)} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${where}.`);
  }

  /**
   * A tap on a Team: picks it, or, with one picked, moves that one to the place tapped, everyone between shifting by
   * one; the picked one again unpicks it. Focus follows the Team moved, which React may have moved to another list.
   */
  function tap(index: number): void {
    const teamId = ladder[index];
    if (pickedAt === index) {
      pick.unpick();
    } else if (pickedAt >= 0) {
      const mover = ladder[pickedAt];
      pick.letGo();
      refocus.current = { id: toggleId(mover), fallback: toggleId(mover) };
      setLadder(moved(ladder, pickedAt, index));
      announceMove(mover, pickedAt, index);
    } else {
      pick.pick(teamId);
      setAnnouncement(`${nameOf(teamId)} picked, at place ${index + 1}. Now tap where they go.`);
    }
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
  function drop(event: DragEndEvent): void {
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
      pick.letGo();
      setLadder(next);
      announceMove(teamId, from, next.indexOf(teamId));
    });
  }

  /** Moves the line under Division `division` (1-based) a Team up or down. */
  function moveLine(division: number, direction: "up" | "down"): void {
    const next = [...sizes];
    next[division - 1] += direction === "down" ? 1 : -1;
    next[division] += direction === "down" ? -1 : 1;
    refocus.current = { id: `line-${direction}-${division}`, fallback: `line-${direction === "up" ? "down" : "up"}-${division}` };
    setSizes(next);
    setAnnouncement(`Division ${division} now has ${next[division - 1]}, Division ${division + 1} has ${next[division]}.`);
  }

  /** One Division more or fewer, with the ladder split evenly again. */
  function changeDivisions(by: 1 | -1): void {
    const next = split(ladder.length, sizes.length + by);
    refocus.current = { id: by > 0 ? "divisions-more" : "divisions-fewer", fallback: by > 0 ? "divisions-fewer" : "divisions-more" };
    setSizes(next);
    setAnnouncement(`${next.length} ${next.length === 1 ? "Division" : "Divisions"}: ${next.join(", ")}.`);
  }

  /** Takes a Team off the ladder, which is split again into the same number of Divisions. */
  function leaveOut(teamId: string): void {
    const next = ladder.filter((id) => id !== teamId);
    // Its row leaves the ladder: focus follows it to its Put back button.
    refocus.current = { id: `put-back-${teamId}`, fallback: `put-back-${teamId}` };
    // Put back later, it isn't still picked.
    if (pick.picked === teamId) pick.letGo();
    setLadder(next);
    setLeftOut([...leftOut, teamId]);
    setSizes(resize(next.length));
    setAnnouncement(`${nameOf(teamId)} left out.`);
  }

  /** Puts a Team left out back on the ladder, at the bottom, and splits it again. */
  function putBack(teamId: string): void {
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
    starts,
    spare,
    placed,
    leftOut,
    canStart,
    announcement,
    pickedAt,
    drag,
    escape: pick.escape,
    pickBar: pick.bar,
    nameOf,
    tap,
    drop,
    moveLine,
    changeDivisions,
    leaveOut,
    putBack,
  };
}
