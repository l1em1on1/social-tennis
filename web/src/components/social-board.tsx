import type { ReactNode } from "react";
import { BallMark } from "@/components/shell/ball-mark";
import { ScrollRegion } from "@/components/ui/scroll-edges";
import { courtLabel, type DrawPlace, type SocialDraw } from "@/lib/social";
import { cx } from "@/lib/cx";
import { hhmm } from "@/lib/times";

type Cell = { courtNumber: number | null; singles: boolean };

/** None when the week has fewer courts now than when it was drawn. */
const cellOf = (game: SocialDraw["rounds"][number]["games"][number]): Cell => ({
  courtNumber: game.courtNumber ?? null,
  singles: game.singles,
});

type Row = { place: DrawPlace; cells: (Cell | null)[] };

const byName = new Intl.Collator("en-GB").compare;

/**
 * It sticks where it starts, past the region's padding (left-1), so it doesn't
 * jump, and covers that padding and the spacing beside it.
 */
const NAMES = "sticky left-1 z-10 bg-board shadow-[-0.5rem_0_0_var(--st-board),0.25rem_0_0_var(--st-board)]";

/**
 * A round with a score keeps who played it, so a place's holder can differ from
 * one round to the next: the row follows the person.
 */
const rowKey = (place: DrawPlace): string =>
  place.empty
    ? `empty:${place.place}`
    : place.playerId
      ? `player:${place.playerId}`
      : place.entryId
        ? `entry:${place.entryId}`
        : `guest:${place.name}:${place.place}`;

/** By name, an empty place last. */
function boardOf(draw: SocialDraw): Row[] {
  const rows = new Map<string, Row>();
  draw.rounds.forEach((round, r) => {
    for (const game of round.games) {
      for (const place of [...game.side1, ...game.side2]) {
        const key = rowKey(place);
        const row = rows.get(key) ?? { place, cells: draw.rounds.map(() => null) };
        row.cells[r] = cellOf(game);
        rows.set(key, row);
      }
    }
  });
  return [...rows.values()].sort((a, b) =>
    a.place.empty !== b.place.empty
      ? Number(a.place.empty) - Number(b.place.empty)
      : byName(a.place.name ?? "", b.place.name ?? "") || a.place.place - b.place.place,
  );
}

/** "Numbers are courts. S is a singles court." */
function boardKey(draw: SocialDraw): string {
  const cells = draw.rounds.flatMap((round) => round.games).map(cellOf);
  const singles = cells.some((cell) => cell.singles) ? " S is a singles court." : "";
  const none = cells.some((cell) => cell.courtNumber === null) ? " ? has no court now." : "";
  return `Numbers are courts.${singles}${none}`;
}

/**
 * The member's own rows have a ball beside the name, and an empty place is in
 * italics, so colour isn't the only sign. A night of many rounds scrolls
 * sideways on its own, and takes focus to; a name's cell is the board's green,
 * so the rounds pass under it.
 */
export function SocialBoard({
  date,
  draw,
  yours,
}: {
  /** The board's ids are by it, as the draw's are. */
  date: string;
  draw: SocialDraw;
  /** By id: their rows are marked. */
  yours: ReadonlySet<string>;
}): ReactNode {
  const caption = `board-${date}`;
  const rows = boardOf(draw);
  return (
    <div className="flex flex-col gap-3 rounded-md bg-board p-4 text-board-fg shadow-card [&_:focus-visible]:outline-ball">
      {/* Seen as the board's title, above what scrolls so it stays put; heard as the caption, in one piece. */}
      <p aria-hidden="true" className="-mb-1 text-sm font-bold tracking-[0.3em] text-ball uppercase">
        The board
      </p>
      <ScrollRegion labelledBy={caption} className="-mx-1 has-[>:focus-visible]:outline-ball" scrollerClassName="px-1">
        <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1 text-sm">
          <caption id={caption} className="sr-only">
            The board: everyone&apos;s court, round by round
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cx(NAMES, "text-left text-xs font-semibold text-board-fg/70")}>
                Name
              </th>
              {draw.rounds.map((round) => (
                <th key={round.round} scope="col" className="text-center text-xs font-semibold whitespace-nowrap text-board-fg/70">
                  <span className="sr-only">Round {round.round}, </span>
                  {hhmm(round.startTime)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ place, cells }) => {
              const own = !place.empty && place.playerId !== null && yours.has(place.playerId);
              return (
                <tr key={rowKey(place)}>
                  <th
                    scope="row"
                    className={cx(
                      NAMES,
                      "min-w-24 pr-2 text-left break-words",
                      place.empty ? "font-normal text-board-fg/60 italic" : own ? "font-bold text-ball" : "font-semibold",
                    )}
                  >
                    {place.empty ? (
                      "Empty place"
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        {own && <BallMark className="size-3.5" />}
                        <span>
                          {place.name}
                          {own && <span className="sr-only"> (yours)</span>}
                        </span>
                      </span>
                    )}
                  </th>
                  {cells.map((cell, r) => (
                    <td key={r} className="text-center">
                      {cell ? (
                        <span
                          className={cx(
                            "inline-flex h-8 min-w-8 items-center justify-center rounded-sm px-1 font-mono text-base font-bold",
                            cell.singles ? "border-2 border-ball text-ball" : own ? "bg-ball text-ball-fg" : "bg-court text-court-fg",
                          )}
                        >
                          <span aria-hidden="true">
                            {cell.courtNumber ?? "?"}
                            {cell.singles && <span className="text-[0.625rem]">S</span>}
                          </span>
                          <span className="sr-only">
                            {courtLabel(cell)}
                            {cell.singles && ", singles"}
                          </span>
                        </span>
                      ) : (
                        <span className="text-board-fg/60">
                          <span aria-hidden="true">–</span>
                          <span className="sr-only">Not playing</span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollRegion>
      <p className="text-xs text-board-fg/70">{boardKey(draw)}</p>
    </div>
  );
}
