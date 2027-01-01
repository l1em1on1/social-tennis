import { courtCount, describeCourtsFilled } from "@/words/social-courts";
import { socialListWords as words } from "@/words/social-list";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import type { components } from "@/lib/api/schema";
import { notEnoughIn, type SocialSingles } from "@/lib/social";

export type SocialListEntry = components["schemas"]["SocialListEntry"];

/** The list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/** In columns where its card has the width (a container query on `@container`). */
const COLUMNS = "divide-y divide-border gap-x-8 @3xl:columns-3";

/**
 * Once the draw's made, the draw says who plays: those with a place in it are
 * the top of the list (the API's follow step), so the line between playing and
 * waiting is the draw's, not the courts' cut.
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
  courts: number;
  singles: SocialSingles;
  /** Top first: `playing`, then `waiting`. */
  ins: SocialListEntry[];
  maybes: SocialListEntry[];
  /** As the API cut them. */
  cut: Places;
  /** Once there's a draw: its places and how many are empty (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; empty: number; doublesCourts: number; singlesCourts: number } | null;
  /** Under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** Its Ins are in order, with no places, since nobody plays. */
  off?: boolean;
}): ReactNode {
  const places = drawn ? { ...drawn, playing: drawn.places - drawn.empty } : cut;
  const empty = drawn?.empty ?? 0;
  const playing = ins.slice(0, places.playing);
  const waiting = ins.slice(places.playing);

  const row = (entry: SocialListEntry, place: number | null): ReactNode => (
    <li key={entry.id} className="flex break-inside-avoid items-baseline justify-between gap-3 py-1.5">
      <p className="min-w-0 font-medium break-words">
        {place !== null && <span className="text-fg-muted">{place}.</span>} {entry.name} {entry.guest && <Badge>{words.guest}</Badge>}
      </p>
      {entry.socialRating !== null && (
        <span className="shrink-0 text-sm text-fg-muted tabular-nums">
          <span className="sr-only">{words.rating}</span>
          {entry.socialRating}
        </span>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {[...ins, ...maybes].some((entry) => entry.socialRating !== null) && <p className="text-sm text-fg-muted">{words.guide}</p>}
      {off ? (
        <Section id={`in-${date}`} title={words.joined} count={ins.length} note={words.off}>
          {ins.length === 0 ? (
            <p className="text-sm text-fg-muted">{words.nobody}</p>
          ) : (
            <ol aria-label={words.joined} className={COLUMNS}>
              {ins.map((entry, offset) => row(entry, offset + 1))}
            </ol>
          )}
        </Section>
      ) : (
        <>
          <Section
            id={`playing-${date}`}
            title={words.playing}
            count={playing.length}
            note={
              drawn
                ? words.drawn({ filled: describeCourtsFilled(places), empty })
                : words.courts({ filled: describeCourtsFilled(places), total: courtCount(courts) })
            }
          >
            {playing.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {ins.length === 0 ? (over ? words.nobody : words.yet) : drawn ? words.left : notEnoughIn({ singles, over })}
              </p>
            ) : (
              <ol aria-label={words.playing} className={COLUMNS}>
                {playing.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            )}
          </Section>

          {waiting.length > 0 && (
            <Section id={`waiting-${date}`} title={words.waiting} count={waiting.length} note={drawn ? words.manual : words.automatic}>
              {/* The line counts from its first, as a member's own place says it ("Waiting: 2nd"). */}
              <ol aria-label={words.waiting} className="divide-y divide-border">
                {waiting.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            </Section>
          )}
        </>
      )}

      {maybes.length > 0 && (
        <Section id={`maybes-${date}`} title={words.maybes} count={maybes.length} note={words.noPlace}>
          <ul aria-label={words.maybes} className="divide-y divide-border">
            {maybes.map((entry) => row(entry, null))}
          </ul>
        </Section>
      )}
    </div>
  );
}
