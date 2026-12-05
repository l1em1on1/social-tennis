"use client";

import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { courtName, describeCourt, type ClubCourt } from "@/lib/social";

/** Whether courts are in number order, so a court picked joins them in it. */
const inNumberOrder = (courts: readonly ClubCourt[]) =>
  courts.every((court, index) => index === 0 || Number(courts[index - 1].number) < Number(court.number));

/** The courts picked, with one more (#352): in number order while they are, or after them once they've been moved. */
export function pickCourt(picked: readonly string[], courtId: string, courts: readonly ClubCourt[]): string[] {
  const byId = new Map(courts.map((court) => [court.id, court]));
  const court = byId.get(courtId);
  if (!court || picked.includes(courtId)) return [...picked];
  const pickedCourts = picked.flatMap((id) => byId.get(id) ?? []);
  if (pickedCourts.length !== picked.length || !inNumberOrder(pickedCourts)) return [...picked, courtId];
  const at = pickedCourts.findIndex((other) => Number(other.number) > Number(court.number));
  return at < 0 ? [...picked, courtId] : [...picked.slice(0, at), courtId, ...picked.slice(at)];
}

/** The courts picked, with the one at `index` moved one place up (-1) or down (+1). */
export function moveCourt(picked: readonly string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (to < 0 || to >= picked.length) return [...picked];
  const moved = [...picked];
  [moved[index], moved[to]] = [moved[to], moved[index]];
  return moved;
}

/**
 * A Social's or a week's courts (#352), picked from its Club's, in order: the first is the top court, where the draw's
 * court 1 is, and a singles court comes after the doubles. Picked, a court goes in number order while the picks are,
 * and its up and down buttons move it. A closed court can't be picked; one picked already stays until it's unticked,
 * marked closed, and is played without. The form sends the picks as `courtIds`, in order.
 */
export function CourtPicker({
  id,
  courts,
  picked,
  onChange,
  hint,
  closedNote,
  error,
}: {
  id: string;
  /** The Club's courts, in number order. */
  courts: readonly ClubCourt[];
  /** The courts picked, by id, the top court first. */
  picked: readonly string[];
  onChange: (picked: string[]) => void;
  hint?: string;
  /** What a closed court picked means: for a Social, its weeks still to start play without it. */
  closedNote: string;
  error?: string;
}) {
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
  const move = (index: number, by: -1 | 1) => {
    const to = index + by;
    const atEnd = to === 0 || to === pickedIds.length - 1;
    const button = atEnd ? (by < 0 ? "down" : "up") : by < 0 ? "up" : "down";
    focusNext.current = `${id}-${pickedIds[index]}-${button}`;
    onChange(moveCourt(pickedIds, index, by));
  };
  const toggle = (courtId: string, checked: boolean) =>
    onChange(checked ? pickCourt(pickedIds, courtId, courts) : pickedIds.filter((other) => other !== courtId));

  const row = (court: ClubCourt, index: number | null) => {
    const checked = index !== null;
    const name = courtName(court.number);
    const closedId = `${id}-${court.id}-closed`;
    return (
      <li key={court.id} className="flex min-h-11 items-center justify-between gap-2 py-1">
        <label className="flex min-w-0 flex-1 items-center gap-3">
          <input
            type="checkbox"
            checked={checked}
            disabled={!checked && court.disabled}
            onChange={(event) => toggle(court.id, event.target.checked)}
            aria-describedby={court.disabled ? closedId : undefined}
            className="size-5 shrink-0 accent-[var(--color-accent)]"
          />
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={court.disabled ? "text-fg-muted" : undefined}>{describeCourt(court)}</span>
            {court.disabled && (
              <span id={closedId}>
                <Badge tone="warning">Closed</Badge>
                {checked && <span className="sr-only">. {closedNote}</span>}
              </span>
            )}
          </span>
        </label>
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
        <p className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          This club has no courts yet. Its managers add them on Manage, and then you can pick them here.
        </p>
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
          {pickedCourts.some((court) => court.disabled) && <p className="text-sm text-fg-muted">{closedNote}</p>}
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
