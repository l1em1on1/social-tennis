"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { moveCourt, pickCourt } from "@/components/court-picks";
import { CourtRow, moveButtonId } from "@/components/court-row";
import { Note } from "@/components/ui/note";
import { closureOn, describeClash, type ClubCourt, type CourtClash } from "@/lib/social";

/** The one it's in that day, or without a day, all of them. */
function closuresOn(court: ClubCourt, date: string | undefined): ClubCourt["closures"] {
  if (date === undefined) return court.closures;
  const on = closureOn(court.closures, date);
  return on ? [on] : [];
}

/**
 * The first is the top court, where the draw's court 1 is. Picked, a court goes
 * in number order while the picks are. What it says of a closed or clashing
 * court is a heads-up that stops no pick. The form sends the picks as
 * `courtIds`, in order.
 */
export function CourtPicker({
  id,
  courts,
  date,
  clashes = [],
  picked,
  onChange,
  hint,
  error,
}: {
  id: string;
  /** In number order, with their closures not over yet. */
  courts: readonly ClubCourt[];
  /**
   * For the closure each court is in that day. Without one, for a Social, every
   * closure.
   */
  date?: string;
  clashes?: readonly CourtClash[];
  /** By id, the top court first. */
  picked: readonly string[];
  onChange: (picked: string[]) => void;
  hint?: string;
  error?: string;
}): ReactNode {
  const byId = new Map(courts.map((court) => [court.id, court]));
  // The Club's alone: the API leaves out any other.
  const pickedIds = picked.filter((courtId) => byId.has(courtId));
  const pickedCourts = pickedIds.flatMap((courtId) => byId.get(courtId) ?? []);
  const others = courts.filter((court) => !pickedIds.includes(court.id));
  // Where focus goes after a move: the button pressed, or the court's other one once it's at the top or the bottom.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    if (focusNext.current) {
      document.getElementById(focusNext.current)?.focus();
      focusNext.current = null;
    }
  });

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const move = (index: number, by: -1 | 1): void => {
    const to = index + by;
    const atEnd = to === 0 || to === pickedIds.length - 1;
    const button = atEnd ? (by < 0 ? "down" : "up") : by < 0 ? "up" : "down";
    focusNext.current = moveButtonId(id, pickedIds[index], button);
    onChange(moveCourt(pickedIds, index, by));
  };
  const toggle = (courtId: string, checked: boolean): void =>
    onChange(checked ? pickCourt(pickedIds, courtId, courts) : pickedIds.filter((other) => other !== courtId));
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={describedBy}>
      <legend className="mb-1.5 text-sm font-medium">Courts</legend>
      {pickedIds.map((courtId) => (
        <input key={courtId} type="hidden" name="courtIds" value={courtId} />
      ))}
      {hint && (
        <p id={hintId} className="-mt-1.5 text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {courts.length === 0 ? (
        <Note>
          <p>This club has no courts yet. Its managers add them on Manage, and then you can pick them here.</p>
        </Note>
      ) : (
        <>
          {pickedCourts.length > 0 && (
            <ol
              aria-label="Picked, the top court first"
              className="flex flex-col divide-y divide-border rounded-md border border-border px-3"
            >
              {pickedCourts.map((court, index) => (
                <CourtRow
                  key={court.id}
                  pickerId={id}
                  court={court}
                  closures={closuresOn(court, date)}
                  clash={describeClash(court, clashes)}
                  checked
                  onToggle={(checked) => toggle(court.id, checked)}
                  move={
                    pickedCourts.length > 1
                      ? { isTop: index === 0, isLast: index === pickedCourts.length - 1, onMove: (by) => move(index, by) }
                      : null
                  }
                />
              ))}
            </ol>
          )}
          {pickedCourts.some((court) => closuresOn(court, date).length > 0) && (
            <p className="text-sm text-fg-muted">Heads-up: a closed court you keep picked is still played on.</p>
          )}
          {others.length > 0 && (
            <ul
              aria-label={pickedCourts.length > 0 ? "Not picked" : "The club's courts"}
              className="flex flex-col divide-y divide-border px-3"
            >
              {others.map((court) => (
                <CourtRow
                  key={court.id}
                  pickerId={id}
                  court={court}
                  closures={closuresOn(court, date)}
                  checked={false}
                  onToggle={(checked) => toggle(court.id, checked)}
                />
              ))}
            </ul>
          )}
        </>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
