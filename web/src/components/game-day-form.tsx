"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Section } from "@/components/ui/section";
import { SubmitButton } from "@/components/ui/submit-button";
import { arrangeGame } from "@/lib/actions/games";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { formatShortDay } from "@/lib/dates";
import { describeWindow, hhmm } from "@/lib/times";
import { arrangeWords } from "@/words/game";

type SharedDay = components["schemas"]["GameAvailability"]["shared"][number];

/**
 * Nothing is saved until Save. Give it a `key` of the day it starts on, so it
 * starts again when that changes.
 */
export function GameDayForm({
  gameId,
  playerId,
  shared,
  agreed,
  stageStart,
  children,
}: {
  gameId: string;
  playerId: string;
  shared: SharedDay[];
  /** Null until they agree one: the form then starts on the first shared day. */
  agreed: { date: string; startTime?: string | null; court?: string | null } | null;
  stageStart: string;
  children: ReactNode;
}): ReactNode {
  const firstDate = agreed?.date ?? shared[0]?.date ?? "";
  const startsAt = agreed ? agreed.startTime : shared[0]?.from;
  // The boxes keep their own values, and state only says which day is marked: one typed before the page's script runs
  // stays as typed (ADR-0042), and is read here once it does.
  const [date, setDate] = useState(firstDate);
  const dateBox = useRef<HTMLInputElement>(null);
  const startBox = useRef<HTMLInputElement>(null);
  const readDate = useCallback((box: HTMLInputElement | null) => {
    dateBox.current = box;
    if (box) setDate(box.value);
  }, []);

  /** A day that suits any time leaves the time as it was. */
  function pick(day: SharedDay): void {
    if (dateBox.current) dateBox.current.value = day.date;
    if (day.from && startBox.current) startBox.current.value = hhmm(day.from);
    setDate(day.date);
  }

  return (
    <>
      <Section id="shared-days" title={arrangeWords.shared.title}>
        {shared.length > 0 && (
          <>
            <p className="text-fg-muted">{arrangeWords.shared.hint}</p>
            <ul aria-label={arrangeWords.shared.title} className="flex flex-wrap gap-2 py-1">
              {shared.map((day) => {
                const picked = day.date === date;
                return (
                  <li key={day.date}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      onClick={() => pick(day)}
                      className={cx(
                        "min-h-11 rounded-full border-2 px-4 font-medium tabular-nums transition-colors",
                        picked ? "border-accent bg-accent-muted text-fg" : "border-border-strong text-accent hover:bg-accent-muted",
                      )}
                    >
                      {formatShortDay(day.date)}, {describeWindow(day.from, day.to)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {children}
      </Section>
      <form action={arrangeGame} onReset={() => setDate(firstDate)} className="flex flex-col gap-3 border-t border-border pt-3">
        <HiddenFields fields={{ gameId, playerId }} />
        <Field id="game-date" label={arrangeWords.date.label} hint={arrangeWords.date.hint}>
          {(control) => (
            <Input
              {...control}
              name="date"
              ref={readDate}
              type="date"
              min={stageStart}
              defaultValue={firstDate}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </Field>
        <Field id="game-start" label={arrangeWords.start.label} hint={arrangeWords.start.hint}>
          {(control) => <Input {...control} name="startTime" ref={startBox} type="time" defaultValue={startsAt ? hhmm(startsAt) : ""} />}
        </Field>
        <Field id="game-court" label={arrangeWords.court.label} hint={arrangeWords.court.hint}>
          {(control) => <Input {...control} name="court" maxLength={50} autoComplete="off" defaultValue={agreed?.court ?? ""} />}
        </Field>
        <div>
          {/* The page's main button until a day is agreed; then that's its score. */}
          <SubmitButton variant={agreed ? "secondary" : "primary"} pendingLabel={arrangeWords.pending}>
            {agreed ? arrangeWords.change : arrangeWords.save}
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
