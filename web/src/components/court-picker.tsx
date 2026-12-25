"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { Note } from "@/components/ui/note";
import { closureOn, courtName, describeClash, describeClosure, describeCourt, type ClubCourt, type CourtClash } from "@/lib/social";

/** Whether courts are in number order, so a court picked joins them in it. */
const inNumberOrder = (courts: readonly ClubCourt[]): boolean =>
  courts.every((court, index) => index === 0 || courts[index - 1].number < court.number);

/** The courts picked, with one more: in number order while they are, or after them once they've been moved. */
function pickCourt(picked: readonly string[], courtId: string, courts: readonly ClubCourt[]): string[] {
  const byId = new Map(courts.map((court) => [court.id, court]));
  const court = byId.get(courtId);
  if (!court || picked.includes(courtId)) return [...picked];
  const pickedCourts = picked.flatMap((id) => byId.get(id) ?? []);
  if (pickedCourts.length !== picked.length || !inNumberOrder(pickedCourts)) return [...picked, courtId];
  const at = pickedCourts.findIndex((other) => other.number > court.number);
  return at < 0 ? [...picked, courtId] : [...picked.slice(0, at), courtId, ...picked.slice(at)];
}

/** The courts picked, with the one at `index` moved one place up (-1) or down (+1). */
function moveCourt(picked: readonly string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= picked.length) return [...picked];
  const moved = [...picked];
  [moved[index], moved[to]] = [moved[to], moved[index]];
  return moved;
}

/**
 * A Social's or a week's courts, picked from its Club's, in order: the first is the top court, where the draw's court
 * 1 is, and a singles court comes after the doubles. Picked, a court goes in number order while the picks are, and
 * its up and down buttons move it. Each says when it's closed, and each picked which other Socials have it at the
 * same time, as heads-ups that stop no pick. The form sends the picks as `courtIds`, in order.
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
  /** The Club's courts, in number order, with their closures not over yet. */
  courts: readonly ClubCourt[];
  /** A week's date, for the closure each court is in that day. Without one, for a Social, every closure. */
  date?: string;
  /** The courts the Club's other Socials have at the same time, on a Social's or a week's edit page. */
  clashes?: readonly CourtClash[];
  /** The courts picked, by id, the top court first. */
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
  /** Moves a picked court one place up or down. Focus follows it, to the same button, or to the other one at an end of the list. */
  const move = (index: number, by: -1 | 1): void => {
    const to = index + by;
    const atEnd = to === 0 || to === pickedIds.length - 1;
    const button = atEnd ? (by < 0 ? "down" : "up") : by < 0 ? "up" : "down";
    focusNext.current = `${id}-${pickedIds[index]}-${button}`;
    onChange(moveCourt(pickedIds, index, by));
  };
  /** Picks a court, or drops it. */
  const toggle = (courtId: string, checked: boolean): void =>
    onChange(checked ? pickCourt(pickedIds, courtId, courts) : pickedIds.filter((other) => other !== courtId));
  /** The closures to warn of: the one on the day being set, or every one when no day is. */
  const closuresOf = (court: ClubCourt): ClubCourt["closures"] => {
    if (date === undefined) return court.closures;
    const on = closureOn(court.closures, date);
    return on ? [on] : [];
  };

  /** One court: its tick box, its warnings and, once picked (`index` is its place in the order), its move buttons. */
  const row = (court: ClubCourt, index: number | null): ReactNode => {
    const checked = index !== null;
    const name = courtName(court.number);
    const closedId = `${id}-${court.id}-closed`;
    const closures = closuresOf(court);
    const clashId = `${id}-${court.id}-clash`;
    const clash = checked ? describeClash(court, clashes) : null;
    const headsUps = [closures.length > 0 ? closedId : null, clash ? clashId : null].filter(Boolean).join(" ") || undefined;
    return (
      <li key={court.id} className="flex min-h-11 items-center justify-between gap-2 py-1">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <label className="flex min-w-0 items-center gap-3">
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => toggle(court.id, event.target.checked)}
              aria-describedby={headsUps}
              className="size-5 shrink-0 accent-[var(--color-accent)]"
            />
            <span>{describeCourt(court)}</span>
          </label>
          {closures.length > 0 && (
            <span id={closedId} className="flex flex-wrap gap-1">
              {closures.map((closure) => (
                <Badge key={closure.id} tone="warning">
                  Closed {describeClosure(closure)}
                </Badge>
              ))}
            </span>
          )}
          {clash && (
            <span id={clashId} className="basis-full text-sm break-words text-fg-muted">
              {clash}
            </span>
          )}
        </span>
        {checked && pickedIds.length > 1 && (
          <span className="flex shrink-0 gap-1">
            <IconButton
              id={`${id}-${court.id}-up`}
              icon="up"
              label={`Move ${name} up`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            />
            <IconButton
              id={`${id}-${court.id}-down`}
              icon="down"
              label={`Move ${name} down`}
              disabled={index === pickedIds.length - 1}
              onClick={() => move(index, 1)}
            />
          </span>
        )}
      </li>
    );
  };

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
              {pickedCourts.map((court, index) => row(court, index))}
            </ol>
          )}
          {pickedCourts.some((court) => closuresOf(court).length > 0) && (
            <p className="text-sm text-fg-muted">Heads-up: a closed court you keep picked is still played on.</p>
          )}
          {others.length > 0 && (
            <ul
              aria-label={pickedCourts.length > 0 ? "Not picked" : "The club's courts"}
              className="flex flex-col divide-y divide-border px-3"
            >
              {others.map((court) => row(court, null))}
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
