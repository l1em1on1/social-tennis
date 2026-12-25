"use client";

import { Fragment, useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { SocialScoreSheet } from "@/components/social-score-sheet";
import { PickBar, usePick } from "@/components/ui/pick-bar";
import { Section } from "@/components/ui/section";
import { giveSocialDrawPlace, swapInSocialDraw } from "@/lib/actions/socials";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { courtLabel, inTheRiver, scoreText, type DrawPlace, type SocialDraw as Draw } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
type Round = Schemas["SocialDrawRound"];
type Entry = Schemas["SocialListEntry"];

/** What's picked, waiting for a second tap: a place in one round, by who holds it, or someone waiting. */
type Picked = { kind: "place"; round: number; place: number; name: string | null } | { kind: "waiting"; entry: Entry };

/** A change to the draw: two places swapped in one round, or someone waiting given a place in every round. */
type Change = { kind: "swap"; round: number; first: number; second: number } | { kind: "give"; place: number; entry: Entry };

type Shown = { rounds: Round[]; waiting: Entry[]; places: DrawPlace[] };

/**
 * The draw with a change made, as it shows until the page comes back with it saved (react.dev, "useOptimistic"): a
 * swap trades two places' spots in that round's games; a place given is held by the one waiting in every round still
 * to score (a round with a score keeps who played it), and whoever held it takes their spot in the line, as the
 * list's two positions swap.
 */
function changed(shown: Shown, change: Change): Shown {
  if (change.kind === "swap") {
    return {
      ...shown,
      rounds: shown.rounds.map((round) => {
        if (round.round !== change.round) return round;
        const all = round.games.flatMap((game) => [...game.side1, ...game.side2]);
        /** The place with this number. */
        const of = (n: number): DrawPlace | undefined => all.find((place) => place.place === n);
        /** The place, with the other's holder if it's one of the two swapped. */
        const swap = (place: DrawPlace): DrawPlace =>
          (place.place === change.first ? of(change.second) : place.place === change.second ? of(change.first) : place) ?? place;
        return { ...round, games: round.games.map((game) => ({ ...game, side1: game.side1.map(swap), side2: game.side2.map(swap) })) };
      }),
    };
  }
  const { entry } = change;
  const held = shown.places.find((place) => place.place === change.place);
  const holder: Entry | null =
    held && !held.empty && held.entryId && held.name
      ? {
          id: held.entryId,
          playerId: held.playerId,
          name: held.name,
          guest: held.guest,
          happyToPlaySingles: false,
          socialRating: null,
          details: null,
        }
      : null;
  /** The place, now held by whoever was waiting if it's the one they were given. */
  const take = (place: DrawPlace): DrawPlace =>
    place.place === change.place
      ? { ...place, entryId: entry.id, playerId: entry.playerId, name: entry.name, guest: entry.guest, empty: false }
      : place;
  return {
    rounds: shown.rounds.map((round) =>
      round.scored
        ? round
        : { ...round, games: round.games.map((game) => ({ ...game, side1: game.side1.map(take), side2: game.side2.map(take) })) },
    ),
    waiting: shown.waiting.flatMap((waiting) => (waiting.id !== entry.id ? [waiting] : holder ? [holder] : [])),
    places: shown.places.map(take),
  };
}

/** What an empty place says under its name, while its managers can fill it: how to, or why they can't yet. */
const emptyHint = (someoneWaiting: boolean): string => (someoneWaiting ? "tap to fill" : "nobody's waiting");

/** A name, or an empty place with its `hint` (`emptyHint`), if it has one. */
function Name({ place, hint = null }: { place: Pick<DrawPlace, "name" | "guest" | "empty">; hint?: string | null }): ReactNode {
  return place.empty ? (
    <span className="flex flex-col leading-tight">
      <span>Empty place</span>
      {/* The space starts the second line, so the words read as two, as they're seen (axe, label-content-name-mismatch). */}
      {hint && <span className="text-xs font-medium"> {hint}</span>}
    </span>
  ) : (
    <span className="break-words">
      {place.name}
      {place.guest && (
        <>
          {" "}
          <span className="rounded-full border border-current px-1.5 text-[0.6875rem] font-semibold whitespace-nowrap">Guest</span>
        </>
      )}
    </span>
  );
}

/**
 * A name as a screen reader hears it, starting with the words shown (WCAG 2.5.3): "Pat Visitor Guest",
 * "Empty place: nobody's waiting".
 */
const spoken = (name: string | null, guest: boolean, hint = ""): string =>
  !name ? `Empty place: ${hint}` : guest ? `${name} Guest` : name;

/**
 * A name on a court's card: a white chip on the court's blue, the same in both themes as the court is, or for an
 * empty place a dashed chip in the ball's yellow, with its words, so colour isn't the only sign.
 */
const chipClasses = (empty: boolean): string =>
  cx(
    "flex min-h-11 w-full min-w-0 items-center justify-center rounded-md px-2 py-1 text-center text-sm font-semibold",
    empty ? "border-2 border-dashed border-ball text-ball" : "bg-[#fff] text-[#0b1f3a]",
  );

/** A name its managers tap on a court's card: a toggle, in the ball's yellow while it's picked. */
const courtToggleClasses = (empty: boolean): string =>
  cx(
    chipClasses(empty),
    "transition-colors",
    empty ? "hover:bg-court-fg/15" : "hover:bg-[#dbe9f9]",
    "aria-pressed:border-2 aria-pressed:border-solid aria-pressed:border-[#fff] aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
  );

/**
 * A court's card is a grid of three columns, a side, the "v" and a side, and each of its parts takes the whole row
 * until the card is wide enough for each side to have 7.5rem, room for a name and its Guest mark (a container query,
 * Tailwind's `@container`): then its sides take the outer columns. On a phone that's a round's one court, or a last
 * court on a row of its own; on a wide screen, a round's one or two.
 */
const WHOLE_ROW = "col-span-3";
const MATCH_SIDE = "col-span-3 @min-[16.5rem]:col-span-1";

/** Someone not in the draw, to tap: on the card's own surface, in the ball's yellow while they're picked. */
const waitingToggleClasses = cx(
  "min-h-11 w-full min-w-0 rounded-md border border-border px-2 py-1 text-left font-medium transition-colors hover:bg-surface-muted",
  "aria-pressed:border-transparent aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
);

/**
 * A week's draw, as its managers plan it: each round, its start time in a ball-yellow pill, and its courts as cards
 * of the court's blue, each with its two sides, "v" between them. Partners stand one above the other, 16px apart, as
 * buttons one above another are (`ButtonStack`). A round's courts fill its row: two abreast on a phone, three on a
 * wide screen, and a court left on a row of its own, or a week's one court, takes the whole of it. A card wide enough
 * for it puts its sides left and right of the "v", as a court is seen from above, so a wide card isn't a column of
 * long chips (`MATCH_SIDE`).
 *
 * Its managers change it by tapping two names: two in the same round swap for that round, and a name in the draw and
 * someone waiting, either way round, give that place to the one waiting in every round. Each name is a toggle button,
 * so it works by keyboard and screen reader as by touch: the first tap picks it (pressed), a second on it unpicks it,
 * as Escape does, and one in another round picks that one instead. While a name is picked, a bar pinned above the nav
 * says what a second tap does, with Cancel; a status line, in the page from the start, says each change aloud. A
 * change shows at once and is saved at once (`swapInSocialDraw`, `giveSocialDrawPlace`), as the list's moves are; if
 * it's refused (the draw changed meanwhile, say), the line takes back its "Done!", and the page shows the draw as it
 * is and says why. Each name keeps its spot on the page, so focus stays on the one tapped while its name changes.
 *
 * Where the week keeps scores, each court's card has its score between the sides, and while its managers can put it
 * in, a button of its own under the names, apart from them (16px). A round with a score says it stays as it was
 * played: a change to the list doesn't reach it, though a swap in it still does.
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
  /** The Ins with no place in the draw, in list order: who can take one. */
  waiting: Entry[];
  /** Its managers can change it now: until the week ends, on the night too. */
  swappable: boolean;
}): ReactNode {
  const [shown, change] = useOptimistic<Shown, Change>({ rounds: draw.rounds, waiting, places: draw.places }, changed);
  // A place given goes to every round still to score once one has a score.
  const every = shown.rounds.some((round) => round.scored) ? "in every round without a score" : "in every round";
  const [announcement, setAnnouncement] = useState("");
  const [saving, startTransition] = useTransition();
  // Where focus goes if its control goes: someone given an empty place leaves the line, and nobody takes their spot.
  const refocus = useRef<string | null>(null);
  const router = useRouter();
  const statusId = `draw-status-${date}`;

  useEffect(() => {
    if (!refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    if (document.activeElement === document.body) document.getElementById(id)?.focus();
  }, [shown]);

  const hint = swappable ? emptyHint(shown.waiting.length > 0) : null;

  /** The id of a place's button, for focus to go back to. */
  const placeId = (round: number, place: number): string => `draw-${date}-${round}-${place}`;
  /** The id of the button of someone waiting, for focus to go back to. */
  const waitingId = (entryId: string): string => `not-drawn-${date}-${entryId}`;
  const pick = usePick<Picked>({
    say: setAnnouncement,
    toggleOf: (held) => (held.kind === "place" ? placeId(held.round, held.place) : waitingId(held.entry.id)),
  });
  const { picked } = pick;

  /** Shows a change at once and says it, then saves it. A refusal comes back with the page, and the draw as it stands. */
  function save(next: Change, done: string): void {
    pick.letGo();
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
        router.replace(changed.refused);
      }
    });
  }

  /**
   * A tap on a place in a round: picks it, swaps it with the one picked, gives it to whoever's picked from those
   * waiting, or lets it go.
   */
  function tapPlace(round: number, spot: DrawPlace): void {
    const n = spot.place;
    const name = spot.empty ? null : spot.name;
    if (picked?.kind === "place" && picked.round === round && picked.place === n) {
      pick.unpick();
    } else if (picked?.kind === "place" && picked.round === round) {
      const pair = `${picked.name ?? "The empty place"} and ${name ?? "the empty place"}`;
      save({ kind: "swap", round, first: picked.place, second: n }, `Done! ${pair} swapped, in round ${round}.`);
    } else if (picked?.kind === "waiting") {
      refocus.current = placeId(round, n);
      const place = name ? `${name}'s place` : "the empty place";
      save({ kind: "give", place: n, entry: picked.entry }, `Done! ${picked.entry.name} takes ${place}, ${every}.`);
    } else {
      pick.pick({ kind: "place", round, place: n, name });
      const others = shown.waiting.length > 0 ? ", or someone not in the draw" : "";
      setAnnouncement(`${name ?? "The empty place"} picked, in round ${round}. Now tap who to swap with in round ${round}${others}.`);
    }
  }

  /** A tap on someone waiting: picks them, gives them the place picked, or lets them go. */
  function tapWaiting(entry: Entry): void {
    if (picked?.kind === "waiting" && picked.entry.id === entry.id) {
      pick.unpick();
    } else if (picked?.kind === "place") {
      refocus.current = placeId(shown.rounds[0]?.round ?? 1, picked.place);
      const place = picked.name ? `${picked.name}'s place` : "the empty place";
      save({ kind: "give", place: picked.place, entry }, `Done! ${entry.name} takes ${place}, ${every}.`);
    } else {
      pick.pick({ kind: "waiting", entry });
      setAnnouncement(`${entry.name} picked. Now tap a name in the draw, and ${entry.name} takes that place ${every}.`);
    }
  }

  /** One place on a court's card: a toggle its managers tap, or the name alone. `court` is as a screen reader hears it. */
  function place(round: number, court: string, spot: DrawPlace): ReactNode {
    if (!swappable) {
      return (
        <span className={chipClasses(spot.empty)}>
          <Name place={spot} hint={hint} />
        </span>
      );
    }
    const n = spot.place;
    return (
      <button
        type="button"
        id={placeId(round, n)}
        aria-label={`${spoken(spot.empty ? null : spot.name, spot.guest, hint ?? "")}, round ${round}, ${court}`}
        aria-pressed={picked?.kind === "place" && picked.round === round && picked.place === n}
        onClick={() => tapPlace(round, spot)}
        className={courtToggleClasses(spot.empty)}
      >
        <Name place={spot} hint={hint} />
      </button>
    );
  }

  /**
   * A side of a game: one name, or two partners, one above the other, 16px apart. Each keeps its spot, so a swap
   * changes the name in it, not the button.
   */
  function side(round: number, court: string, places: DrawPlace[]): ReactNode {
    return (
      <div className={cx(MATCH_SIDE, "flex flex-col gap-4")}>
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
    // Escape unpicks, wherever focus is in the draw, the pinned bar's Cancel too.
    <div className="flex flex-col gap-4" onKeyDown={swappable ? pick.escape : undefined}>
      {swappable && (
        // In the page from the start, so a screen reader hears each change to it; empty until the first tap. The
        // pinned bar shows what's picked where the tap was; this line keeps what was done.
        <p id={statusId} role="status" className="text-sm font-medium">
          {announcement}
        </p>
      )}
      <div className="flex flex-col gap-6" aria-busy={saving || undefined}>
        {shown.rounds.map((round) => {
          const n = round.round;
          const heading = `round-${date}-${n}`;
          return (
            <section key={n} aria-labelledby={heading} className="flex flex-col gap-2">
              <h3 id={heading} className="flex items-center justify-between gap-2">
                <span className="text-xl font-black">Round {n}</span>{" "}
                <span className="rounded-full bg-ball px-3 py-0.5 text-sm font-bold text-ball-fg">
                  <span className="sr-only">· </span>
                  {hhmm(round.startTime)}
                </span>
              </h3>
              {round.scored && swappable && (
                <p className="text-sm text-fg-muted">It has a score, so changes to the list leave it as it was played.</p>
              )}
              {/* Each court at least 9rem, so two abreast on a phone and three on a wide screen; growing, they fill
                  the row they're on. */}
              <ol aria-label={`Round ${n}'s courts`} className="flex flex-wrap gap-2">
                {round.games.map((game) => {
                  const court = game.court;
                  // By its number at the Club, "Court 6".
                  const heard = courtLabel(game);
                  return (
                    <li
                      key={court}
                      className="@container grid grow basis-36 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] content-start gap-2 rounded-md border-l-4 border-ball bg-court p-2 text-court-fg [&_:focus-visible]:outline-ball"
                    >
                      <p className={cx(WHOLE_ROW, "text-xs font-bold break-words uppercase")}>
                        {courtLabel(game)}
                        {game.singles && " · singles"}
                      </p>
                      {side(n, heard, game.side1)}
                      <p className={cx(MATCH_SIDE, "self-center text-center text-xs leading-4 font-bold text-court-muted")}>
                        {game.score ? (
                          // Its score, side 1's games first: "against, 6–4" to a screen reader.
                          <>
                            <span className="sr-only">against, </span>
                            <span className="font-mono text-base leading-4 text-court-fg">{scoreText(game.score)}</span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">v</span>
                            <span className="sr-only">against</span>
                          </>
                        )}
                      </p>
                      {side(n, heard, game.side2)}
                      {game.canScore && (
                        // Apart from the names to tap: 16px above it, as buttons one above another are.
                        <div className={cx(WHOLE_ROW, "mt-2")}>
                          <SocialScoreSheet
                            socialId={socialId}
                            date={date}
                            manage
                            round={n}
                            court={courtLabel(game)}
                            game={game}
                            river={inTheRiver(draw, court)}
                            short
                            triggerClassName="w-full px-2"
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        {swappable && shown.waiting.length > 0 && (
          <Section id={`not-drawn-${date}`} title="Not in the draw" count={shown.waiting.length} note="in list order">
            <ul aria-label="Not in the draw" className="grid grid-cols-2 gap-x-2 gap-y-4">
              {shown.waiting.map((entry, index) => (
                // Keyed by its spot in the line, so focus stays there when the name in it changes.
                <li key={index}>
                  <button
                    type="button"
                    id={waitingId(entry.id)}
                    aria-label={`${spoken(entry.name, entry.guest)}, not in the draw`}
                    aria-pressed={picked?.kind === "waiting" && picked.entry.id === entry.id}
                    onClick={() => tapWaiting(entry)}
                    className={waitingToggleClasses}
                  >
                    <Name place={{ name: entry.name, guest: entry.guest, empty: false }} />
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      {swappable && picked && (
        <PickBar statusId={statusId} {...pick.bar}>
          {announcement}
        </PickBar>
      )}
    </div>
  );
}
