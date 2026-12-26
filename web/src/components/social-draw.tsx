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

/** Waiting for a second tap. */
type Picked = { kind: "place"; round: number; place: number; name: string | null } | { kind: "waiting"; entry: Entry };

/** A swap is in one round; a place is given in every round. */
type Change = { kind: "swap"; round: number; first: number; second: number } | { kind: "give"; place: number; entry: Entry };

type Shown = { rounds: Round[]; waiting: Entry[]; places: DrawPlace[] };

/**
 * As it shows until the page comes back with it saved (react.dev,
 * "useOptimistic"). A place given is held in every round still to score, and
 * whoever held it takes their spot in the line.
 */
function changed(shown: Shown, change: Change): Shown {
  if (change.kind === "swap") {
    return {
      ...shown,
      rounds: shown.rounds.map((round) => {
        if (round.round !== change.round) return round;
        const all = round.games.flatMap((game) => [...game.side1, ...game.side2]);
        const of = (n: number): DrawPlace | undefined => all.find((place) => place.place === n);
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

const emptyHint = (someoneWaiting: boolean): string => (someoneWaiting ? "tap to fill" : "nobody's waiting");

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

/** Starts with the words shown (WCAG 2.5.3). */
const spoken = (name: string | null, guest: boolean, hint = ""): string =>
  !name ? `Empty place: ${hint}` : guest ? `${name} Guest` : name;

/**
 * An empty place has its words and a dashed edge, so colour isn't the only
 * sign.
 */
const chipClasses = (empty: boolean): string =>
  cx(
    "flex min-h-11 w-full min-w-0 items-center justify-center rounded-md px-2 py-1 text-center text-sm font-semibold",
    empty ? "border-2 border-dashed border-ball text-ball" : "bg-[#fff] text-[#0b1f3a]",
  );

const courtToggleClasses = (empty: boolean): string =>
  cx(
    chipClasses(empty),
    "transition-colors",
    empty ? "hover:bg-court-fg/15" : "hover:bg-[#dbe9f9]",
    "aria-pressed:border-2 aria-pressed:border-solid aria-pressed:border-[#fff] aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
  );

/**
 * Each part takes the whole row until the card is wide enough for each side to
 * have 7.5rem, room for a name and its Guest mark (a container query,
 * Tailwind's `@container`): then its sides take the outer columns of three.
 */
const WHOLE_ROW = "col-span-3";
const MATCH_SIDE = "col-span-3 @min-[16.5rem]:col-span-1";

const waitingToggleClasses = cx(
  "min-h-11 w-full min-w-0 rounded-md border border-border px-2 py-1 text-left font-medium transition-colors hover:bg-surface-muted",
  "aria-pressed:border-transparent aria-pressed:bg-ball aria-pressed:text-ball-fg aria-pressed:hover:bg-ball-hover",
);

/**
 * Two names tapped in the same round swap for that round; a name in the draw
 * and someone waiting, either way round, give that place to the one waiting in
 * every round. Each name is a toggle button, so it works by keyboard and screen
 * reader as by touch. A change shows at once and is saved at once; if it's
 * refused, the line takes back its "Done!", and the page shows the draw as it
 * is and says why. Each name keeps its spot on the page, so focus stays on the
 * one tapped while its name changes.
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

  const placeId = (round: number, place: number): string => `draw-${date}-${round}-${place}`;
  const waitingId = (entryId: string): string => `not-drawn-${date}-${entryId}`;
  const pick = usePick<Picked>({
    say: setAnnouncement,
    toggleOf: (held) => (held.kind === "place" ? placeId(held.round, held.place) : waitingId(held.entry.id)),
  });
  const { picked } = pick;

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

  /** `court` is as a screen reader hears it. */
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
   * Each place keeps its spot, so a swap changes the name in it, not the
   * button.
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
