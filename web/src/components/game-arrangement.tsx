import type { ReactNode } from "react";
import { GameDayForm } from "@/components/game-day-form";
import { Card } from "@/components/ui/card";
import { IconLink } from "@/components/ui/icon-button";
import { TextLink } from "@/components/ui/text-link";
import type { components } from "@/lib/api/schema";
import { formatShortDay } from "@/lib/dates";
import { hhmm } from "@/lib/times";
import { andList } from "@/lib/list";
import { arrangeWords } from "@/words/game";

type Availability = components["schemas"]["GameAvailability"];

/**
 * "Agreed for Sat 20 Jul, 18:30 · 6 - astro". A Game arranged before times has
 * its Date alone.
 */
export function describeArrangement(date: string, startTime?: string | null, court?: string | null): string {
  return arrangeWords.agreedFor(`${formatShortDay(date)}${startTime ? `, ${hhmm(startTime)}` : ""}${court ? ` · ${court}` : ""}`);
}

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
  playerId: string;
  availability: Availability;
  date?: string | null;
  /** None for a Game arranged before times. */
  startTime?: string | null;
  court?: string | null;
  dateSetBy?: string | null;
  stageStart: string;
}): ReactNode {
  const { shared, notGiven } = availability;
  return (
    <Card title={arrangeWords.title} aria-label={arrangeWords.title}>
      <div className="flex flex-col gap-3 text-sm">
        {date && (
          <div className="flex items-center gap-2 rounded-md border border-accent bg-accent-muted py-1 pr-1 pl-3">
            <p role="note" className="min-w-0 flex-1 py-1 break-words">
              <strong>{describeArrangement(date, startTime, court)}</strong>
              {dateSetBy ? <span className="text-fg-muted">, {arrangeWords.setBy(dateSetBy)}</span> : null}
            </p>
            {/* A calendar file for the agreed Date: a plain link, so the phone hands it to its calendar. */}
            <IconLink icon="calendar" tone="accent" label={arrangeWords.addToCalendar} href={`/games/${gameId}/calendar`} download />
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
              {notGiven.length > 0 ? arrangeWords.shared.waitingFor(andList(notGiven)) : arrangeWords.shared.none}
            </p>
          )}
          <p>
            <TextLink href={`/leagues/${leagueId}/availability`}>{arrangeWords.yourAvailability}</TextLink>
          </p>
        </GameDayForm>
      </div>
    </Card>
  );
}
