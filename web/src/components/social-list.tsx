"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { SheetDialog } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { removeFromSocialList, reorderSocialList } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { describeCourtsFilled, notEnoughIn, placesOf, type SocialSingles } from "@/lib/social";

export type SocialListEntry = components["schemas"]["SocialListEntry"];

/** "Level 3 · Female · Rating 12 · happy to play singles": what the managers see of a name (#15). Never an email. */
function detailsOf(entry: SocialListEntry): string | null {
  if (!entry.details) return null;
  const { level, gender, rating } = entry.details;
  return [
    entry.guest ? null : level === null ? "No level" : `Level ${Number(level)}`,
    gender,
    `Rating ${Number(rating)}`,
    entry.happyToPlaySingles ? "happy to play singles" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The courts a week's places fill, and how many of its Ins play: the list's cut, or the draw's. */
type Places = { playing: number; doublesCourts: number; singlesCourts: number };

/**
 * A week's list (#15, ADR-0038): who's playing, cut from the top by the week's courts, who's waiting in order, and the
 * Maybes, who are never placed. Its managers see each name's Level, gender and Rating, and a mark where a one-gender
 * Social's player hasn't set theirs.
 *
 * Once the draw's made (#16), the draw says who plays: its places are held by the top of the list, as many as it has
 * (the API's follow step), so the line between playing and waiting is the draw's, not the courts' cut. After someone
 * leaves with nobody waiting, the draw keeps its places, and the list says one is empty.
 *
 * While the week is open, and on the night until it ends (#120), its managers sort it as the League start sorts its
 * ladder (#7): up and down buttons, easier
 * with a thumb or a screen reader than dragging, with focus kept on the button and each move announced. Each move
 * shows at once and is saved at once, the whole order sent (`reorderSocialList`); if the list changed meanwhile, the
 * page reloads with it as it is and says so. Before a draw, the places follow the order as the API cuts them
 * (`placesOf`), so a move shows who's in and who waits before it's saved; with one, a move across its line hands that
 * place on in every round, which the list says before and as it happens. One sheet takes anyone off, which each name's
 * button opens.
 */
export function SocialList({
  socialId,
  date,
  courts,
  singles,
  ins,
  maybes,
  cut,
  drawn = null,
  editable,
  over = false,
  off = false,
}: {
  socialId: string;
  date: string;
  /** The week's courts and singles, as they are: the places follow them. */
  courts: number;
  singles: SocialSingles;
  /** The Ins, top first: `playing`, then `waiting`. */
  ins: SocialListEntry[];
  maybes: SocialListEntry[];
  /** The list's places as the API cut them, for the order as saved. */
  cut: Places;
  /** Once there's a draw (#16): its places, empty ones too (`drawPlaces`), and the courts it's on. */
  drawn?: { places: number; doublesCourts: number; singlesCourts: number } | null;
  /** Whether its managers can change it: a week open, or under way (#120). */
  editable: boolean;
  /** The week is under way or played, so replies are closed: nothing is "yet". */
  over?: boolean;
  /** The week is off, as members see it: its Ins in order, with no places, since nobody plays (#332 review). */
  off?: boolean;
}) {
  const saved = ins.map((entry) => entry.id);
  // Each move shows at once, until the page comes back with the order as saved (react.dev, "useOptimistic").
  const [order, setOrder] = useOptimistic(saved);
  const [saving, startTransition] = useTransition();
  const [announcement, setAnnouncement] = useState("");
  // The control to keep focus on once the list re-renders, and its partner for when it can't go further.
  const refocus = useRef<{ id: string; fallback: string } | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState<SocialListEntry | null>(null);
  const router = useRouter();

  const byId = new Map(ins.map((entry) => [entry.id, entry]));
  // A name the page no longer has (taken off in another tab) drops out until the order saved comes back.
  const ordered = order.flatMap((id) => byId.get(id) ?? []);
  // Who plays in an order: the draw's places from the top, once there's a draw; before one, the courts' cut as the API
  // makes it, worked out again only while its managers sort it.
  const placesIn = (happyToPlaySingles: boolean[]): Places =>
    drawn
      ? { ...drawn, playing: Math.min(drawn.places, happyToPlaySingles.length) }
      : editable
        ? placesOf(singles, courts, happyToPlaySingles)
        : cut;
  const places = placesIn(ordered.map((entry) => entry.happyToPlaySingles));
  const empty = drawn ? Math.max(0, drawn.places - ordered.length) : 0;

  useEffect(() => {
    if (!refocus.current) return;
    const { id, fallback } = refocus.current;
    refocus.current = null;
    const control = document.getElementById(id) as HTMLButtonElement | null;
    (control && !control.disabled ? control : document.getElementById(fallback))?.focus();
  }, [order]);

  function move(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    const next = ordered.map((entry) => entry.id);
    [next[index], next[target]] = [next[target], next[index]];
    const entry = ordered[index];
    refocus.current = { id: `move-${direction}-${entry.id}`, fallback: `move-${direction === "up" ? "down" : "up"}-${entry.id}` };
    const after = placesIn(next.map((id) => byId.get(id)?.happyToPlaySingles ?? false));
    const where = `${entry.name} moved ${direction} to place ${target + 1}, ${target < after.playing ? "playing" : "waiting"}`;
    // Across the draw's line, the one moving the other way hands their place on, or takes it, in every round.
    const other = ordered[target];
    const crossed = drawn && index < places.playing !== target < places.playing;
    setAnnouncement(
      !crossed
        ? `${where}.`
        : direction === "down"
          ? `${where}. ${other.name} takes their place in the draw.`
          : `${where}, and takes ${other.name}'s place in the draw.`,
    );
    startTransition(async () => {
      setOrder(next);
      // A message from before (a refusal, a name added) no longer says how the list stands once a move is saved: the
      // page drops it, where it is, keeping focus and the scroll (Next.js docs, `router.replace`).
      if ((await reorderSocialList(socialId, date, next)) === "saved" && window.location.search) {
        router.replace(window.location.pathname, { scroll: false });
      }
    });
  }

  function takeOff(entry: SocialListEntry) {
    // The sheet shows the chosen name before it opens, not the one before (react.dev, "flushSync").
    flushSync(() => setLeaving(entry));
    sheet.current?.showModal();
  }

  function row(entry: SocialListEntry, place: number | null) {
    const details = detailsOf(entry);
    const index = place === null ? -1 : place - 1;
    return (
      <li key={entry.id} className="flex items-center gap-2 py-1.5">
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words">
            {place !== null && <span className="text-fg-muted">{place}.</span>} {entry.name} {entry.guest && <Badge>Guest</Badge>}{" "}
            {entry.details?.genderUnset && <Badge tone="warning">Gender not set</Badge>}
          </p>
          {details && <p className="text-sm break-words text-fg-muted">{details}</p>}
        </div>
        {editable && (
          <div className="flex">
            {place !== null && (
              <>
                <IconButton
                  id={`move-up-${entry.id}`}
                  icon="up"
                  label={`Move ${entry.name} up`}
                  disabled={index === 0}
                  onClick={() => move(index, "up")}
                />
                <IconButton
                  id={`move-down-${entry.id}`}
                  icon="down"
                  label={`Move ${entry.name} down`}
                  disabled={index === ordered.length - 1}
                  onClick={() => move(index, "down")}
                />
              </>
            )}
            <IconButton
              icon="personMinus"
              word="Take off"
              className="w-16"
              tone="danger"
              label={`Take off ${entry.name}`}
              aria-haspopup="dialog"
              onClick={() => takeOff(entry)}
            />
          </div>
        )}
      </li>
    );
  }

  const playing = ordered.slice(0, places.playing);
  const waiting = ordered.slice(places.playing);
  // A week that's off, as members see it: the Ins in order, kept for its coming back, with nobody given a place.
  const offList = (
    <section aria-labelledby={`in-${date}`} className="flex flex-col gap-1">
      <h3 id={`in-${date}`} className="font-semibold">
        In ({ordered.length}) <span className="text-sm font-normal text-fg-muted">· it&apos;s off, so nobody plays</span>
      </h3>
      {ordered.length === 0 ? (
        <p className="text-sm text-fg-muted">Nobody&apos;s on the list.</p>
      ) : (
        <ol aria-label="In" className="divide-y divide-border">
          {ordered.map((entry, offset) => row(entry, offset + 1))}
        </ol>
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-4">
      {off ? (
        offList
      ) : (
        <>
          <section aria-labelledby={`playing-${date}`} className="flex flex-col gap-1">
            <h3 id={`playing-${date}`} className="font-semibold">
              Playing ({playing.length}){" "}
              <span className="text-sm font-normal text-fg-muted">
                {drawn
                  ? `· in the draw, on ${describeCourtsFilled(places)}${empty > 0 ? `, ${empty === 1 ? "a place" : `${empty} places`} empty` : ""}`
                  : `· ${describeCourtsFilled(places)}, of ${courts} ${courts === 1 ? "court" : "courts"}`}
              </span>
            </h3>
            {drawn && editable && waiting.length > 0 && (
              <p className="text-sm">
                The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round.
              </p>
            )}
            {playing.length === 0 ? (
              <p className="text-sm text-fg-muted">
                {ordered.length === 0 ? (over ? "Nobody's on the list." : "Nobody's in yet.") : notEnoughIn(singles, over)}
              </p>
            ) : (
              <ol aria-label="Playing" aria-busy={saving || undefined} className="divide-y divide-border">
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
              <ol aria-label="Waiting" aria-busy={saving || undefined} className="divide-y divide-border">
                {/* While its managers sort it, a move goes across the whole list, so the places run on. Otherwise the line counts from its first, as a member's own place says it ("Waiting: 2nd"). */}
                {waiting.map((entry, offset) => row(entry, editable ? playing.length + offset + 1 : offset + 1))}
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

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {editable && (
        <SheetDialog dialogRef={sheet} title={leaving ? `Take ${leaving.name} off the list?` : "Take them off the list?"}>
          {leaving && (
            <>
              <p className="text-fg-muted">
                {/* Under way, replies are closed (#120): only its managers can put a Player back (#344 review). */}
                {leaving.guest
                  ? `${leaving.name} comes off this week's list.`
                  : over
                    ? `${leaving.name} comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.`
                    : `${leaving.name} comes off this week's list, with no reply. They can reply again, and go to the end.`}
              </p>
              <form action={removeFromSocialList}>
                <input type="hidden" name="socialId" value={socialId} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="entryId" value={leaving.id} />
                <input type="hidden" name="name" value={leaving.name} />
                <SubmitButton variant="danger" fullWidth pendingLabel="Taking off…">
                  Take off the list
                </SubmitButton>
              </form>
            </>
          )}
        </SheetDialog>
      )}
    </div>
  );
}
