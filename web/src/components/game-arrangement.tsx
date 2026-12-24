import type { ReactNode } from "react";
import Link from "next/link";
import { GameDayForm } from "@/components/game-day-form";
import { Card } from "@/components/ui/card";
import { IconLink } from "@/components/ui/icon-button";
import type { components } from "@/lib/api/schema";
import { formatShortDay } from "@/lib/dates";
import { hhmm } from "@/lib/times";
import { andList } from "@/lib/list";

type Availability = components["schemas"]["GameAvailability"];

/**
 * "Agreed for Sat 20 Jul, 18:30 · 6 - astro": a Game's agreed Date, start time and Court, for anyone who can see it.
 * A Game arranged before times has its Date alone.
 */
export function describeArrangement(date: string, startTime?: string | null, court?: string | null) {
  return `Agreed for ${formatShortDay(date)}${startTime ? `, ${hhmm(startTime)}` : ""}${court ? ` · ${court}` : ""}`;
}

/**
 * When a Game is played, for its own Players while it can be arranged: the days and times that suit everyone in it,
 * who hasn't said yet, and the agreed Date with its start time and Court, which any of them sets and the last change
 * stands. When they're free is a page of their own.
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
  /** None for a Game arranged before times. */
  startTime?: string | null;
  court?: string | null;
  dateSetBy?: string | null;
  /** The first day it can be played. */
  stageStart: string;
}): ReactNode {
  const { shared, notGiven } = availability;
  return (
    <Card title="When to play" aria-label="When to play">
      <div className="flex flex-col gap-3 text-sm">
        {date && (
          <div className="flex items-center gap-2 rounded-md border border-accent bg-accent-muted py-1 pr-1 pl-3">
            <p role="note" className="min-w-0 flex-1 py-1 break-words">
              <strong>{describeArrangement(date, startTime, court)}</strong>
              {dateSetBy ? <span className="text-fg-muted">, set by {dateSetBy}</span> : null}
            </p>
            {/* A calendar file for the agreed Date: a plain link, so the phone hands it to its calendar. */}
            <IconLink icon="calendar" tone="accent" label="Add to calendar" href={`/games/${gameId}/calendar`} download />
          </div>
        )}
        <GameDayForm
          // It starts again when what's agreed changes, or, with nothing agreed, the day it suggests: naming a sub can move it.
          key={(date ? [date, startTime, court] : [shared[0]?.date, shared[0]?.from]).join("|")}
          gameId={gameId}
          playerId={playerId}
          shared={shared}
          agreed={date ? { date, startTime, court } : null}
          stageStart={stageStart}
        >
          {shared.length === 0 && (
            <p className="text-fg-muted">
              {notGiven.length > 0
                ? `None yet: waiting for ${andList(notGiven)} to say when they're free.`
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
        </GameDayForm>
      </div>
    </Card>
  );
}
