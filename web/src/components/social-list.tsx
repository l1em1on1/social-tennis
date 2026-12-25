import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import type { components } from "@/lib/api/schema";
import { courtCount, describeCourtsFilled, notEnoughIn, type SocialSingles } from "@/lib/social";

export type SocialListEntry = components["schemas"]["SocialListEntry"];

/** The courts a week's places fill, and how many of its Ins play: the list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/**
 * A week's list as its members see it: who's playing, cut from the top by the week's courts, who's waiting
 * in order, and the Maybes, who are never placed; by name, guests with a badge, each Player with a game in this Social
 * beside their rating in it. Its managers plan it on their own
 * page (`SocialListPlanner`).
 *
 * Once the draw's made, the draw says who plays: those with a place in it are the top of the list (the API's follow
 * step), so the line between playing and waiting is the draw's, not the courts' cut. After someone leaves, their
 * place is empty until a manager fills it, whoever's waiting, and the list says so. On a week that's off, nobody
 * plays: the Ins in order, kept for its coming back.
 */
export function SocialList({
  date,
  courts,
  singles,
  ins,
  maybes,
  cut,
  drawn = null,
  over = false,
  off = false,
}: {
  date: string;
  /** The week's courts and singles, as they are. */
  courts: number;
  singles: SocialSingles;
  /** The Ins, top first: `playing`, then `waiting`. */
  ins: SocialListEntry[];
  maybes: SocialListEntry[];
  /** The list's places as the API cut them. */
  cut: Places;
  /** Once there's a draw: its places and how many are empty (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; empty: number; doublesCourts: number; singlesCourts: number } | null;
  /** The week is under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** The week is off: its Ins in order, with no places, since nobody plays. */
  off?: boolean;
}): ReactNode {
  const places = drawn ? { ...drawn, playing: drawn.places - drawn.empty } : cut;
  const empty = drawn?.empty ?? 0;
  const playing = ins.slice(0, places.playing);
  const waiting = ins.slice(places.playing);

  /** One name on the list, with its place, if it has one, and its rating in this Social. */
  const row = (entry: SocialListEntry, place: number | null): ReactNode => (
    <li key={entry.id} className="flex items-baseline justify-between gap-3 py-1.5">
      <p className="min-w-0 font-medium break-words">
        {place !== null && <span className="text-fg-muted">{place}.</span>} {entry.name} {entry.guest && <Badge>Guest</Badge>}
      </p>
      {entry.socialRating !== null && (
        <span className="shrink-0 text-sm text-fg-muted tabular-nums">
          <span className="sr-only">rating </span>
          {entry.socialRating}
        </span>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {[...ins, ...maybes].some((entry) => entry.socialRating !== null) && (
        <p className="text-sm text-fg-muted">The number by a name is their rating in this social, from its scores alone.</p>
      )}
      {off ? (
        <Section id={`in-${date}`} title="In" count={ins.length} note="it's off, so nobody plays">
          {ins.length === 0 ? (
            <p className="text-sm text-fg-muted">Nobody&apos;s on the list.</p>
          ) : (
            <ol aria-label="In" className="divide-y divide-border">
              {ins.map((entry, offset) => row(entry, offset + 1))}
            </ol>
          )}
        </Section>
      ) : (
        <>
          <Section
            id={`playing-${date}`}
            title="Playing"
            count={playing.length}
            note={
              drawn
                ? `in the draw, on ${describeCourtsFilled(places)}${empty > 0 ? `, ${empty === 1 ? "a place" : `${empty} places`} empty` : ""}`
                : `${describeCourtsFilled(places)}, of ${courtCount(courts)}`
            }
          >
            {playing.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {ins.length === 0
                  ? over
                    ? "Nobody's on the list."
                    : "Nobody's in yet."
                  : drawn
                    ? "Everyone in the draw has left."
                    : notEnoughIn(singles, over)}
              </p>
            ) : (
              <ol aria-label="Playing" className="divide-y divide-border">
                {playing.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            )}
          </Section>

          {waiting.length > 0 && (
            <Section
              id={`waiting-${date}`}
              title="Waiting"
              count={waiting.length}
              note={drawn ? "a manager fills any place that comes up" : "in order: the first moves up when someone leaves"}
            >
              {/* The line counts from its first, as a member's own place says it ("Waiting: 2nd"). */}
              <ol aria-label="Waiting" className="divide-y divide-border">
                {waiting.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            </Section>
          )}
        </>
      )}

      {maybes.length > 0 && (
        <Section id={`maybes-${date}`} title="Maybes" count={maybes.length} note="never given a place">
          <ul aria-label="Maybes" className="divide-y divide-border">
            {maybes.map((entry) => row(entry, null))}
          </ul>
        </Section>
      )}
    </div>
  );
}
