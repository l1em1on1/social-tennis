import { socialDrawWords as words } from "@/words/social-draw";
import { Fragment, type ReactNode } from "react";
import type { Round } from "@/components/social-draw-change";
import { Name, spoken } from "@/components/social-draw-name";
import { Button } from "@/components/ui/button";
import { SocialScoreSheet } from "@/components/social-score-sheet";
import type { PlaceTaps } from "@/components/use-social-draw";
import { cx } from "@/lib/cx";
import { courtLabel, type DrawPlace, inTheRiver, scoreText, type SocialDraw } from "@/lib/social";
import { hhmm } from "@/lib/times";
import { versusWord } from "@/words/controls";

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
const chipClasses = (empty: boolean, won = false): string =>
  cx(
    "flex min-h-11 w-full min-w-0 items-center justify-center rounded-md px-2 py-1 text-center text-sm",
    won ? "font-black" : "font-semibold",
    empty ? "border-2 border-dashed border-ball text-ball" : won ? "bg-ball text-ball-fg" : "bg-[#fff] text-[#0b1f3a]",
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
const MATCH_SIDE = "col-span-3 @min-[16.5rem]:col-span-1";

function Place({
  round,
  court,
  spot,
  taps,
  won,
}: {
  round: number;
  court: string;
  spot: DrawPlace;
  taps: PlaceTaps | null;
  won: boolean;
}): ReactNode {
  if (!taps) {
    return (
      <span className={chipClasses(spot.empty, won)}>
        <Name place={spot} />
      </span>
    );
  }
  return (
    <button
      type="button"
      id={taps.idOf(round, spot.place)}
      aria-label={words.place({ name: spoken(spot.empty ? null : spot.name, spot.guest, taps.hint), round, court })}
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
          {index > 0 && <span className="sr-only">{words.together}</span>}
          <Place round={round} court={court} spot={spot} taps={taps} won={won} />
        </Fragment>
      ))}
      {won && <span className="sr-only">{words.won}</span>}
    </div>
  );
}

interface Drawn {
  date: string;
  manager?: ManagerControls;
}

function Court({ round, game, date, manager }: { round: number; game: Game } & Drawn): ReactNode {
  const taps = manager?.taps ?? null;
  const { score } = game;
  // Managers use the same highlight to select places for a swap.
  const showWinner = !manager && !!score;
  // By its number at the Club, "Court 6".
  const label = courtLabel(game);
  return (
    <li className="@container flex grow basis-36 flex-col gap-2 rounded-md border-l-4 border-ball bg-court p-2 text-court-fg [&_:focus-visible]:outline-ball">
      <p className="text-xs font-bold break-words uppercase">
        {label}
        {game.singles && " · singles"}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2">
        <Side round={round} court={label} places={game.side1} taps={taps} won={showWinner && score.side1 > score.side2} />
        <p className={cx(MATCH_SIDE, "self-center text-center text-xs leading-4 font-bold text-court-muted")}>
          <span aria-hidden="true">{versusWord}</span>
          <span className="sr-only">{words.against}</span>
        </p>
        <Side round={round} court={label} places={game.side2} taps={taps} won={showWinner && score.side2 > score.side1} />
      </div>
      {/* At the foot of the card, so a row of courts has its scores and its buttons in line. */}
      {(score || (manager && game.canScore)) && (
        <div className="mt-auto flex flex-col gap-2">
          {score && <p className="text-center font-mono text-4xl leading-none font-black">{scoreText(score)}</p>}
          {manager && game.canScore && (
            // Apart from the names to tap: 16px above it, as buttons one above another are.
            <div className="mt-2">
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
        </div>
      )}
    </li>
  );
}

/** On a wide screen only: a phone shows every round. */
interface Fold {
  folded: boolean;
  toggle: () => void;
}

export function SocialDrawRound({ round, fold, ...drawn }: { round: Round; fold?: Fold } & Drawn): ReactNode {
  const n = round.round;
  const Heading = drawn.manager ? "h3" : "h4";
  const heading = `round-${drawn.date}-${n}`;
  const courts = `${heading}-courts`;
  const folded = fold?.folded ?? false;
  return (
    <section
      aria-labelledby={heading}
      className={cx("flex flex-col gap-2", folded && "md:rounded-md md:border md:border-border md:px-3 md:py-1")}
    >
      <div className="flex items-center gap-3">
        <Heading id={heading} className="flex flex-1 items-center justify-between gap-2">
          <span className="text-xl font-black">{words.round(n)}</span>{" "}
          <span className="rounded-full bg-ball px-3 py-0.5 text-sm font-bold text-ball-fg">
            <span className="sr-only">· </span>
            {hhmm(round.startTime)}
          </span>
        </Heading>
        {fold && (
          <div className="hidden items-center gap-3 md:flex">
            {folded && <p className="text-sm text-fg-muted">{words.allScored(round.games.length)}</p>}
            <Button variant="ghost" aria-expanded={!folded} aria-controls={courts} aria-describedby={heading} onClick={fold.toggle}>
              {folded ? words.show : words.hide}
            </Button>
          </div>
        )}
      </div>
      <div id={courts} className={cx("flex flex-col gap-2", folded && "md:hidden")}>
        {round.scored && drawn.manager?.taps && <p className="text-sm text-fg-muted">{words.scored}</p>}
        {/* Each court at least 9rem, so two abreast on a phone and up to six on a wide screen; growing, they fill the row
            they're on. */}
        <ol aria-label={words.courts(n)} className="flex flex-wrap gap-2">
          {round.games.map((game) => (
            <Court key={game.court} round={n} game={game} {...drawn} />
          ))}
        </ol>
      </div>
    </section>
  );
}
