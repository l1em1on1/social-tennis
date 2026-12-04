"use client";

import { Fragment, useEffect, useOptimistic, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { giveSocialDrawPlace, swapInSocialDraw } from "@/lib/actions";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { courtLabel, type DrawPlace } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
type Round = Schemas["SocialDrawRound"];
type Entry = Schemas["SocialListEntry"];

/** What's picked, waiting for a second tap: a place in one round, by who holds it, or someone waiting. */
type Picked = { kind: "place"; round: number; place: number; name: string | null } | { kind: "waiting"; entry: Entry };

/** A change to the draw: two places swapped in one round, or someone waiting given a place in every round. */
type Change = { kind: "swap"; round: number; first: number; second: number } | { kind: "give"; place: number; entry: Entry };

type Shown = { rounds: Round[]; waiting: Entry[] };

/**
 * The draw with a change made, as it shows until the page comes back with it saved (react.dev, "useOptimistic"): a
 * swap trades two places' spots in that round's games; a place given is held by the one waiting in every round, and
 * whoever held it takes their spot in the line, as the list's two positions swap (#333).
 */
function changed(shown: Shown, change: Change): Shown {
  if (change.kind === "swap") {
    return {
      ...shown,
      rounds: shown.rounds.map((round) => {
        if (Number(round.round) !== change.round) return round;
        const all = round.games.flatMap((game) => [...game.side1, ...game.side2]);
        const of = (n: number) => all.find((place) => Number(place.place) === n);
        const swap = (place: DrawPlace) =>
          (Number(place.place) === change.first ? of(change.second) : Number(place.place) === change.second ? of(change.first) : place) ??
          place;
        return { ...round, games: round.games.map((game) => ({ ...game, side1: game.side1.map(swap), side2: game.side2.map(swap) })) };
      }),
    };
  }
  const { entry } = change;
  const held = shown.rounds[0]?.games
    .flatMap((game) => [...game.side1, ...game.side2])
    .find((place) => Number(place.place) === change.place);
  const holder: Entry | null =
    held && !held.empty && held.entryId && held.name
      ? { id: held.entryId, playerId: held.playerId, name: held.name, guest: held.guest, happyToPlaySingles: false, details: null }
      : null;
  const take = (place: DrawPlace): DrawPlace =>
    Number(place.place) === change.place
      ? { ...place, entryId: entry.id, playerId: entry.playerId, name: entry.name, guest: entry.guest, empty: false }
      : place;
  return {
    rounds: shown.rounds.map((round) => ({
      ...round,
      games: round.games.map((game) => ({ ...game, side1: game.side1.map(take), side2: game.side2.map(take) })),
    })),
    waiting: shown.waiting.flatMap((waiting) => (waiting.id !== entry.id ? [waiting] : holder ? [holder] : [])),
  };
}

/** A name as a game shows it: the name and a Guest badge, or an empty place, marked, saying nobody's waiting to take it. */
function Name({ place }: { place: DrawPlace }) {
  return place.empty ? (
    <span className="flex flex-col leading-tight">
      <span className="font-semibold">Empty place</span>
      {/* The space starts the second line, so the words read as two, as they're seen (axe, label-content-name-mismatch). */}
      <span className="text-xs"> nobody&apos;s waiting</span>
    </span>
  ) : (
    <span className="break-words">
      {place.name}
      {place.guest && (
        <>
          {" "}
          <Badge>Guest</Badge>
        </>
      )}
    </span>
  );
}

/**
 * A name as a screen reader hears it, starting with the words shown (WCAG 2.5.3): "Pat Visitor Guest",
 * "Empty place: nobody's waiting".
 */
const spoken = (name: string | null, guest: boolean, empty = false) =>
  empty || !name ? "Empty place: nobody's waiting" : guest ? `${name} Guest` : name;

/** An empty place, highlighted: a dashed amber box, with its words, so colour isn't the only sign. */
const emptyClasses = "rounded-md border-2 border-dashed border-warning bg-warning-muted px-2 text-warning";

/** A name its managers tap: a 44px toggle, in the ball's yellow while it's picked. */
const toggleClasses = (empty: boolean) =>
  cx(
    empty ? emptyClasses : "rounded-md border border-border px-2",
    "min-h-11 w-full min-w-0 py-1 text-left font-medium transition-colors hover:bg-surface-muted",
    "aria-pressed:border-transparent aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
  );

/**
 * A week's draw (#16): each round, its start time, and its courts, each with its two sides. Members see it by name,
 * guests too; an empty place is marked, saying nobody is waiting to take it.
 *
 * Its managers change it by tapping two names, the owner's pick: two in the same round swap for that round, and a
 * name in the draw and someone waiting, either way round, give that place to the one waiting in every round. Each name
 * is a toggle button, so it works by keyboard and screen reader as by touch: the first tap picks it (pressed), a
 * second on it unpicks it, as Escape does, and one in another round picks that one instead. What's picked, and each
 * change, is said aloud and shown. A change shows at once and is saved at once (`swapInSocialDraw`,
 * `giveSocialDrawPlace`), as the list's moves are; if it's refused (the draw changed meanwhile, say), the line takes
 * back its "Done!", and the page shows the draw as it is and says why. Each name keeps its spot on the page, so focus stays on the one tapped while its name changes.
 */
export function SocialDraw({
  socialId,
  date,
  rounds,
  waiting,
  swappable,
}: {
  socialId: string;
  date: string;
  rounds: Round[];
  /** The Ins with no place in the draw, in list order: who can take one. */
  waiting: Entry[];
  /** Its managers can change it now: until the week ends, on the night too. */
  swappable: boolean;
}) {
  const [shown, change] = useOptimistic<Shown, Change>({ rounds, waiting }, changed);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [saving, startTransition] = useTransition();
  // Where focus goes if its control goes: someone given an empty place leaves the line, and nobody takes their spot.
  const refocus = useRef<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    if (document.activeElement === document.body) document.getElementById(id)?.focus();
  }, [shown]);

  const placeId = (round: number, place: number) => `draw-${date}-${round}-${place}`;

  function save(next: Change, done: string) {
    setPicked(null);
    setAnnouncement(done);
    startTransition(async () => {
      change(next);
      const changed =
        next.kind === "swap"
          ? await swapInSocialDraw(socialId, date, next.round, next.first, next.second)
          : await giveSocialDrawPlace(socialId, date, next.place, next.entry.id);
      if (changed === "saved") {
        // A message from before (a refusal, the draw made) no longer says how it stands: the page drops it, where it is.
        if (window.location.search) router.replace(window.location.pathname, { scroll: false });
      } else if (changed) {
        // Refused: it didn't happen, so the line takes back its "Done!", and the page says why at its top, with the
        // draw as it is now (the action refreshed it).
        setAnnouncement("");
        router.replace(`${window.location.pathname}?refused=${encodeURIComponent(changed.refused)}&draw=change`);
      }
    });
  }

  function unpick() {
    setPicked(null);
    setAnnouncement("Nothing picked.");
  }

  function tapPlace(round: number, spot: DrawPlace) {
    const n = Number(spot.place);
    const name = spot.empty ? null : spot.name;
    if (picked?.kind === "place" && picked.round === round && picked.place === n) {
      unpick();
    } else if (picked?.kind === "place" && picked.round === round) {
      const pair = `${picked.name ?? "The empty place"} and ${name ?? "the empty place"}`;
      save({ kind: "swap", round, first: picked.place, second: n }, `Done! ${pair} swapped, in round ${round}.`);
    } else if (picked?.kind === "waiting") {
      refocus.current = placeId(round, n);
      const place = name ? `${name}'s place` : "the empty place";
      save({ kind: "give", place: n, entry: picked.entry }, `Done! ${picked.entry.name} takes ${place}, in every round.`);
    } else {
      setPicked({ kind: "place", round, place: n, name });
      const others = shown.waiting.length > 0 ? ", or someone not in the draw" : "";
      setAnnouncement(`${name ?? "The empty place"} picked, in round ${round}. Now tap who to swap with in round ${round}${others}.`);
    }
  }

  function tapWaiting(entry: Entry) {
    if (picked?.kind === "waiting" && picked.entry.id === entry.id) {
      unpick();
    } else if (picked?.kind === "place") {
      refocus.current = placeId(Number(shown.rounds[0]?.round ?? 1), picked.place);
      const place = picked.name ? `${picked.name}'s place` : "the empty place";
      save({ kind: "give", place: picked.place, entry }, `Done! ${entry.name} takes ${place}, in every round.`);
    } else {
      setPicked({ kind: "waiting", entry });
      setAnnouncement(`${entry.name} picked. Now tap a name in the draw, and ${entry.name} takes that place in every round.`);
    }
  }

  function escape(event: KeyboardEvent) {
    if (event.key === "Escape" && picked) unpick();
  }

  /** One place in a game: a toggle its managers tap, or the name alone. `court` is as a screen reader hears it. */
  function place(round: number, court: string, spot: DrawPlace) {
    if (!swappable) {
      return (
        <span className={cx("min-w-0 py-1", spot.empty && emptyClasses)}>
          <Name place={spot} />
        </span>
      );
    }
    const n = Number(spot.place);
    return (
      <button
        type="button"
        id={placeId(round, n)}
        aria-label={`${spoken(spot.name, spot.guest, spot.empty)}, round ${round}, ${court}`}
        aria-pressed={picked?.kind === "place" && picked.round === round && picked.place === n}
        onClick={() => tapPlace(round, spot)}
        className={toggleClasses(spot.empty)}
      >
        <Name place={spot} />
      </button>
    );
  }

  /**
   * A side of a game, on a row: one name, or two partners side by side, so no two names its managers tap are closer
   * than 16px one above the other (#255). Each keeps its spot, so a swap changes the name in it, not the button.
   */
  function side(round: number, court: string, places: DrawPlace[]) {
    return (
      <div className={cx("grid gap-2", places.length > 1 && "grid-cols-2")}>
        {places.map((spot, index) => (
          <Fragment key={index}>
            {index > 0 && <span className="sr-only">and</span>}
            {place(round, court, spot)}
          </Fragment>
        ))}
      </div>
    );
  }

  return (
    // Escape unpicks, wherever focus is in the draw.
    <div className="flex flex-col gap-4" onKeyDown={swappable ? escape : undefined}>
      {swappable && (
        // In the page from the start, so a screen reader hears each change to it; empty until the first tap.
        <p role="status" className="text-sm font-medium">
          {announcement}
        </p>
      )}
      <div className="flex flex-col gap-4" aria-busy={saving || undefined}>
        {shown.rounds.map((round) => {
          const n = Number(round.round);
          const heading = `round-${date}-${n}`;
          return (
            <section key={n} aria-labelledby={heading} className="flex flex-col gap-1">
              <h3 id={heading} className="font-semibold">
                Round {n} <span className="text-sm font-normal text-fg-muted">· {hhmm(round.startTime)}</span>
              </h3>
              <ol aria-label={`Round ${n}'s courts`} className="divide-y divide-border">
                {round.games.map((game) => {
                  const court = Number(game.court);
                  // By the name its managers gave it for the week, or "court 2" (#120).
                  const heard = game.courtName || `court ${court}`;
                  return (
                    <li key={court} className="flex flex-col gap-1 py-2">
                      <p className="text-sm font-semibold break-words text-fg-muted">
                        {courtLabel(game)}
                        {game.singles && " · singles"}
                      </p>
                      {side(n, heard, game.side1)}
                      <p className="text-center text-sm font-semibold text-fg-muted">
                        <span aria-hidden="true">v</span>
                        <span className="sr-only">against</span>
                      </p>
                      {side(n, heard, game.side2)}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        {swappable && shown.waiting.length > 0 && (
          <section aria-labelledby={`not-drawn-${date}`} className="flex flex-col gap-1">
            <h3 id={`not-drawn-${date}`} className="font-semibold">
              Not in the draw ({shown.waiting.length}) <span className="text-sm font-normal text-fg-muted">· in list order</span>
            </h3>
            <ul aria-label="Not in the draw" className="grid grid-cols-2 gap-x-2 gap-y-4">
              {shown.waiting.map((entry, index) => (
                // Keyed by its spot in the line, so focus stays there when the name in it changes.
                <li key={index}>
                  <button
                    type="button"
                    aria-label={`${spoken(entry.name, entry.guest)}, not in the draw`}
                    aria-pressed={picked?.kind === "waiting" && picked.entry.id === entry.id}
                    onClick={() => tapWaiting(entry)}
                    className={toggleClasses(false)}
                  >
                    <Name
                      place={{ place: 0, entryId: entry.id, playerId: entry.playerId, name: entry.name, guest: entry.guest, empty: false }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
