import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { arrangeGame } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { describeWindow, hhmm } from "@/lib/times";

type Availability = components["schemas"]["GameAvailability"];

const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);

/** A whole day in words, read in UTC so no zone moves it (ADR-0016): "Sat 20 Jul". */
export const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * "Agreed for Sat 20 Jul, 18:30 · 6 - astro": a Game's agreed Date, start time (#276) and Court, for anyone who
 * can see it (#9). A Game arranged before times has its Date alone.
 */
export function describeArrangement(date: string, startTime?: string | null, court?: string | null) {
  return `Agreed for ${shortDay(date)}${startTime ? `, ${hhmm(startTime)}` : ""}${court ? ` · ${court}` : ""}`;
}

/**
 * When a Game is played (#9, owner 2026-11-27), for its own Players while it
 * has no score: the days and times that suit everyone in it (#276), who
 * hasn't said yet, and the agreed Date with its start time and Court, which
 * any of them sets and the last change stands. When they're free is a page
 * of their own.
 */
export function GameArrangement({
  gameId,
  leagueId,
  playerId,
  availability,
  date,
  startTime,
  court,
  dateSetBy,
  stageStart,
}: {
  gameId: string;
  leagueId: string;
  /** The Acting Player, who plays in it. */
  playerId: string;
  availability: Availability;
  date?: string | null;
  /** Its start time (#276); none for a Game arranged before times. */
  startTime?: string | null;
  court?: string | null;
  dateSetBy?: string | null;
  /** The first day it can be played. */
  stageStart: string;
}) {
  const { shared } = availability;
  // The first shared day starts the form, with its window's start, until a Date is agreed.
  const firstDay = shared[0];
  return (
    <Card title="When to play" aria-label="When to play">
      <div className="flex flex-col gap-3 text-sm">
        {date && (
          <p role="note" className="rounded-md border border-accent bg-accent-muted px-3 py-2">
            <strong>{describeArrangement(date, startTime, court)}</strong>
            {dateSetBy ? <span className="text-fg-muted">, set by {dateSetBy}</span> : null}
          </p>
        )}
        {date && (
          // A calendar file for the agreed Date (#9 part 3): a plain link, so the phone hands it to its calendar.
          <p>
            <a href={`/games/${gameId}/calendar`} download className="font-medium text-accent underline">
              Add to calendar
            </a>
          </p>
        )}
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">Days that suit everyone</h3>
          {shared.length > 0 ? (
            <ul aria-label="Days that suit everyone" className="flex flex-wrap gap-2">
              {shared.map((day) => (
                <li key={day.date} className="rounded-full border border-border px-3 py-1 tabular-nums">
                  {shortDay(day.date)}, {describeWindow(day.from, day.to)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted">
              {availability.notGiven.length > 0
                ? `None yet: waiting for ${list(availability.notGiven)} to say when they're free.`
                : "None yet: no day suits everyone."}
            </p>
          )}
          <p>
            <Link
              href={`/leagues/${leagueId}/availability`}
              className="inline-flex min-h-11 items-center font-medium text-accent underline"
            >
              Your availability
            </Link>
          </p>
        </div>
        <form action={arrangeGame} className="flex flex-col gap-3 border-t border-border pt-3">
          <input type="hidden" name="gameId" value={gameId} />
          <input type="hidden" name="playerId" value={playerId} />
          <Field id="game-date" label="Agreed date" hint="Any of you can set it or change it. Leave it empty to clear it.">
            {(control) => <Input {...control} name="date" type="date" min={stageStart} defaultValue={date ?? firstDay?.date ?? ""} />}
          </Field>
          <Field id="game-start" label="Start time" hint="Needed with the date.">
            {(control) => (
              <Input
                {...control}
                name="startTime"
                type="time"
                defaultValue={startTime ? hhmm(startTime) : !date && firstDay?.from ? hhmm(firstDay.from) : ""}
              />
            )}
          </Field>
          <Field id="game-court" label="Court (optional)" hint="For yourselves, e.g. 6 - astro.">
            {(control) => <Input {...control} name="court" maxLength={50} autoComplete="off" defaultValue={court ?? ""} />}
          </Field>
          <div>
            <SubmitButton pendingLabel="Saving…">{date ? "Change" : "Save"}</SubmitButton>
          </div>
        </form>
      </div>
    </Card>
  );
}
