import { Fragment, type ReactNode } from "react";
import type { Round } from "@/components/social-draw-change";
import { Name, spoken } from "@/components/social-draw-name";
import { SocialScoreSheet } from "@/components/social-score-sheet";
import type { PlaceTaps } from "@/components/use-social-draw";
import { cx } from "@/lib/cx";
import { courtLabel, type DrawPlace, inTheRiver, scoreText, type SocialDraw } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Game = Round["games"][number];

/** Members enter scores from their own games. Only the manager view passes controls here. */
interface ManagerControls {
  socialId: string;
  draw: Pick<SocialDraw, "format" | "doublesCourts" | "singlesCourts">;
  /** Null once it can't be changed. */
  taps: PlaceTaps | null;
}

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

function Place({ round, court, spot, taps }: { round: number; court: string; spot: DrawPlace; taps: PlaceTaps | null }): ReactNode {
  if (!taps) {
    return (
      <span className={chipClasses(spot.empty)}>
        <Name place={spot} />
      </span>
    );
  }
  return (
    <button
      type="button"
      id={taps.idOf(round, spot.place)}
      aria-label={`${spoken(spot.empty ? null : spot.name, spot.guest, taps.hint)}, round ${round}, ${court}`}
      aria-pressed={taps.isPicked(round, spot.place)}
      onClick={() => taps.tap(round, spot)}
      className={courtToggleClasses(spot.empty)}
    >
      <Name place={spot} hint={taps.hint} />
    </button>
  );
}

/**
 * Each place keeps its spot, so a swap changes the name in it, not the
 * button.
 */
function Side({
  round,
  court,
  places,
  taps,
  won,
}: {
  round: number;
  court: string;
  places: DrawPlace[];
  taps: PlaceTaps | null;
  won: boolean;
}): ReactNode {
  return (
    <div className={cx(MATCH_SIDE, "flex flex-col gap-4")}>
      {places.map((spot, index) => (
        <Fragment key={index}>
          {index > 0 && <span className="sr-only">and</span>}
          <Place round={round} court={court} spot={spot} taps={taps} />
        </Fragment>
      ))}
      {won && (
        <span role="img" aria-label="won" className="text-center font-bold">
          ✓
        </span>
      )}
    </div>
  );
}

/** Its score, side 1's games first: "against, 6–4" to a screen reader. */
function Against({ score }: { score: Game["score"] }): ReactNode {
  return (
    <p className={cx(MATCH_SIDE, "self-center text-center text-xs leading-4 font-bold text-court-muted")}>
      {score ? (
        <>
          <span className="sr-only">against, </span>
          <span className="font-mono text-base leading-4 text-court-fg">{scoreText(score)}</span>
        </>
      ) : (
        <>
          <span aria-hidden="true">v</span>
          <span className="sr-only">against</span>
        </>
      )}
    </p>
  );
}

interface Drawn {
  date: string;
  manager?: ManagerControls;
}

function Court({ round, game, date, manager }: { round: number; game: Game } & Drawn): ReactNode {
  const taps = manager?.taps ?? null;
  const { score } = game;
  // Keep the winner's tick on the member view. On the manager's court it could look like a selected place.
  const showWinner = !manager && !!score;
  // By its number at the Club, "Court 6".
  const label = courtLabel(game);
  return (
    <li className="@container grid grow basis-36 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] content-start gap-2 rounded-md border-l-4 border-ball bg-court p-2 text-court-fg [&_:focus-visible]:outline-ball">
      <p className={cx(WHOLE_ROW, "text-xs font-bold break-words uppercase")}>
        {label}
        {game.singles && " · singles"}
      </p>
      <Side round={round} court={label} places={game.side1} taps={taps} won={showWinner && score.side1 > score.side2} />
      <Against score={score} />
      <Side round={round} court={label} places={game.side2} taps={taps} won={showWinner && score.side2 > score.side1} />
      {manager && game.canScore && (
        // Apart from the names to tap: 16px above it, as buttons one above another are.
        <div className={cx(WHOLE_ROW, "mt-2")}>
          <SocialScoreSheet
            socialId={manager.socialId}
            date={date}
            manage
            round={round}
            court={label}
            game={game}
            river={inTheRiver(manager.draw, game.court)}
            short
            triggerClassName="w-full px-2"
          />
        </div>
      )}
    </li>
  );
}

export function SocialDrawRound({ round, ...drawn }: { round: Round } & Drawn): ReactNode {
  const n = round.round;
  const Heading = drawn.manager ? "h3" : "h4";
  const heading = `round-${drawn.date}-${n}`;
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2">
      <Heading id={heading} className="flex items-center justify-between gap-2">
        <span className="text-xl font-black">Round {n}</span>{" "}
        <span className="rounded-full bg-ball px-3 py-0.5 text-sm font-bold text-ball-fg">
          <span className="sr-only">· </span>
          {hhmm(round.startTime)}
        </span>
      </Heading>
      {round.scored && drawn.manager?.taps && (
        <p className="text-sm text-fg-muted">It has a score, so changes to the list leave it as it was played.</p>
      )}
      {/* Each court at least 9rem, so two abreast on a phone and three on a wide screen; growing, they fill the row
          they're on. */}
      <ol aria-label={`Round ${n}'s courts`} className="flex flex-wrap gap-2">
        {round.games.map((game) => (
          <Court key={game.court} round={n} game={game} {...drawn} />
        ))}
      </ol>
    </section>
  );
}
