"use client";

import { socialDrawWords as words } from "@/words/social-draw";
import { useState, type ComponentProps, type ReactNode } from "react";
import type { Entry } from "@/components/social-draw-change";
import { Name, spoken } from "@/components/social-draw-name";
import { SocialDrawRound } from "@/components/social-draw-round";
import { PickBar } from "@/components/ui/pick-bar";
import { Section } from "@/components/ui/section";
import { useSocialDraw, type WaitingTaps } from "@/components/use-social-draw";
import { cx } from "@/lib/cx";
import { roundFinished, type SocialDraw as Draw } from "@/lib/social";

const waitingToggleClasses = cx(
  "min-h-11 w-full min-w-0 rounded-md border border-border px-2 py-1 text-left font-medium transition-colors hover:bg-surface-muted",
  "aria-pressed:border-transparent aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
);

function NotInTheDraw({ date, waiting, taps }: { date: string; waiting: Entry[]; taps: WaitingTaps }): ReactNode {
  return (
    <Section id={`not-drawn-${date}`} title={words.waiting} count={waiting.length} note={words.order}>
      <ul aria-label={words.waiting} className="grid grid-cols-2 gap-x-2 gap-y-4">
        {waiting.map((entry, index) => (
          // Keyed by its spot in the line, so focus stays there when the name in it changes.
          <li key={index}>
            <button
              type="button"
              id={taps.idOf(entry.id)}
              aria-label={words.waitingName(spoken(entry.name, entry.guest))}
              aria-pressed={taps.isPicked(entry.id)}
              onClick={() => taps.tap(entry)}
              className={waitingToggleClasses}
            >
              <Name place={{ name: entry.name, guest: entry.guest, empty: false }} />
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * Starts folded once every court has its score, but for the last round. One
 * open stays open when its last score goes in.
 */
function FoldingRound({
  last,
  round,
  manager,
  date,
  onHide,
}: { last: boolean; onHide: () => void } & Pick<ComponentProps<typeof SocialDrawRound>, "round" | "date"> & {
    manager: NonNullable<ComponentProps<typeof SocialDrawRound>["manager"]>;
  }): ReactNode {
  const finished = !last && roundFinished(manager.draw, round);
  const [folded, setFolded] = useState(finished);
  const toggle = (): void => {
    if (!folded) onHide();
    setFolded(!folded);
  };
  return <SocialDrawRound round={round} fold={finished ? { folded, toggle } : undefined} date={date} manager={manager} />;
}

/**
 * Two names tapped in the same round swap for that round; a name in the draw
 * and someone waiting, either way round, give that place to the one waiting in
 * every round. Each name is a toggle button, so it works by keyboard and screen
 * reader as by touch, and keeps its spot on the page, so focus stays on the one
 * tapped while its name changes.
 */
export function SocialDraw({
  socialId,
  date,
  draw,
  waiting,
  swappable,
}: {
  socialId: string;
  date: string;
  draw: Pick<Draw, "format" | "doublesCourts" | "singlesCourts" | "rounds" | "places">;
  /** In list order: who can take a place. */
  waiting: Entry[];
  /** Until the week ends, on the night too. */
  swappable: boolean;
}): ReactNode {
  const taps = useSocialDraw({ socialId, date, draw: { rounds: draw.rounds, waiting, places: draw.places } });
  const { shown, announcement } = taps;
  const statusId = `draw-status-${date}`;

  return (
    // Escape unpicks, wherever focus is in the draw, the pinned bar's Cancel too.
    <div className="flex flex-col gap-4" onKeyDown={swappable ? taps.escape : undefined}>
      {swappable && (
        // In the page from the start, so a screen reader hears each change to it; empty until the first tap. The
        // pinned bar shows what's picked where the tap was; this line keeps what was done.
        <p id={statusId} role="status" className="text-sm font-medium">
          {announcement}
        </p>
      )}
      <div className="flex flex-col gap-6" aria-busy={taps.saving || undefined}>
        {shown.rounds.map((round, index) => (
          <FoldingRound
            key={round.round}
            round={round}
            last={index === shown.rounds.length - 1}
            date={date}
            manager={{ socialId, draw, taps: swappable ? taps.places : null }}
            onHide={() => taps.hideRound(round.round)}
          />
        ))}
        {swappable && shown.waiting.length > 0 && <NotInTheDraw date={date} waiting={shown.waiting} taps={taps.waiting} />}
      </div>

      {swappable && taps.anyPicked && (
        <PickBar statusId={statusId} {...taps.pickBar}>
          {announcement}
        </PickBar>
      )}
    </div>
  );
}
