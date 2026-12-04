import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { courtCount, describeCourtsFilled, notEnoughIn, type SocialSingles } from "@/lib/social";

export type SocialListEntry = components["schemas"]["SocialListEntry"];

/** The courts a week's places fill, and how many of its Ins play: the list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/**
 * A week's list as its members see it (#15 PR 4b, ADR-0038): who's playing, cut from the top by the week's courts, who's
 * waiting in order, and the Maybes, who are never placed; by name, guests with a badge. Its managers plan it on their
 * own page (`SocialListPlanner`, #343).
 *
 * Once the draw's made (#16), the draw says who plays: its places are held by the top of the list, as many as it has
 * (the API's follow step), so the line between playing and waiting is the draw's, not the courts' cut. After someone
 * leaves with nobody waiting, the draw keeps its places, and the list says one is empty. On a week that's off, nobody
 * plays: the Ins in order, kept for its coming back (#332 review).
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
  /** Once there's a draw (#16): its places, empty ones too (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; doublesCourts: number; singlesCourts: number } | null;
  /** The week is under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** The week is off: its Ins in order, with no places, since nobody plays (#332 review). */
  off?: boolean;
}) {
  const places = drawn ? { ...drawn, playing: Math.min(drawn.places, ins.length) } : cut;
  const empty = drawn ? Math.max(0, drawn.places - ins.length) : 0;
  const playing = ins.slice(0, places.playing);
  const waiting = ins.slice(places.playing);

  const row = (entry: SocialListEntry, place: number | null) => (
    <li key={entry.id} className="py-1.5">
      <p className="font-medium break-words">
        {place !== null && <span className="text-fg-muted">{place}.</span>} {entry.name} {entry.guest && <Badge>Guest</Badge>}
      </p>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {off ? (
        <section aria-labelledby={`in-${date}`} className="flex flex-col gap-1">
          <h3 id={`in-${date}`} className="font-semibold">
            In ({ins.length}) <span className="text-sm font-normal text-fg-muted">· it&apos;s off, so nobody plays</span>
          </h3>
          {ins.length === 0 ? (
            <p className="text-sm text-fg-muted">Nobody&apos;s on the list.</p>
          ) : (
            <ol aria-label="In" className="divide-y divide-border">
              {ins.map((entry, offset) => row(entry, offset + 1))}
            </ol>
          )}
        </section>
      ) : (
        <>
          <section aria-labelledby={`playing-${date}`} className="flex flex-col gap-1">
            <h3 id={`playing-${date}`} className="font-semibold">
              Playing ({playing.length}){" "}
              <span className="text-sm font-normal text-fg-muted">
                {drawn
                  ? `· in the draw, on ${describeCourtsFilled(places)}${empty > 0 ? `, ${empty === 1 ? "a place" : `${empty} places`} empty` : ""}`
                  : `· ${describeCourtsFilled(places)}, of ${courtCount(courts)}`}
              </span>
            </h3>
            {playing.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {ins.length === 0 ? (over ? "Nobody's on the list." : "Nobody's in yet.") : notEnoughIn(singles, over)}
              </p>
            ) : (
              <ol aria-label="Playing" className="divide-y divide-border">
                {playing.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            )}
          </section>

          {waiting.length > 0 && (
            <section aria-labelledby={`waiting-${date}`} className="flex flex-col gap-1">
              <h3 id={`waiting-${date}`} className="font-semibold">
                Waiting ({waiting.length}){" "}
                <span className="text-sm font-normal text-fg-muted">· in order: the first moves up when someone leaves</span>
              </h3>
              {/* The line counts from its first, as a member's own place says it ("Waiting: 2nd"). */}
              <ol aria-label="Waiting" className="divide-y divide-border">
                {waiting.map((entry, offset) => row(entry, offset + 1))}
              </ol>
            </section>
          )}
        </>
      )}

      {maybes.length > 0 && (
        <section aria-labelledby={`maybes-${date}`} className="flex flex-col gap-1">
          <h3 id={`maybes-${date}`} className="font-semibold">
            Maybes ({maybes.length}) <span className="text-sm font-normal text-fg-muted">· never given a place</span>
          </h3>
          <ul aria-label="Maybes" className="divide-y divide-border">
            {maybes.map((entry) => row(entry, null))}
          </ul>
        </section>
      )}
    </div>
  );
}
