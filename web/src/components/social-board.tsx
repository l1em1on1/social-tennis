import { BallMark } from "@/components/shell/ball-mark";
import { andList, courtLabel, type DrawPlace, type SocialDraw } from "@/lib/social";
import { cx } from "@/lib/cx";
import { hhmm } from "@/lib/times";

/** Where a place plays in one round: its court, by number and name (#120), and whether it's a singles court. */
type Cell = { court: number; courtName: string | null; singles: boolean };

/** One row of the board: a place in the draw, who holds it, and its court each round. */
type Row = { place: DrawPlace; cells: (Cell | null)[] };

const byName = new Intl.Collator("en-GB").compare;

/**
 * The board's rows (#343): one per place in the draw, with its court in each round, by name, an empty place last. A
 * place is held by the same name in every round, so its first sighting names the row.
 */
export function boardOf(draw: SocialDraw): Row[] {
  const rows = new Map<number, Row>();
  draw.rounds.forEach((round, r) => {
    for (const game of round.games) {
      for (const place of [...game.side1, ...game.side2]) {
        const n = Number(place.place);
        const row = rows.get(n) ?? { place, cells: draw.rounds.map(() => null) };
        row.cells[r] = { court: Number(game.court), courtName: game.courtName, singles: game.singles };
        rows.set(n, row);
      }
    }
  });
  return [...rows.values()].sort((a, b) =>
    a.place.empty !== b.place.empty
      ? Number(a.place.empty) - Number(b.place.empty)
      : byName(a.place.name ?? "", b.place.name ?? "") || Number(a.place.place) - Number(b.place.place),
  );
}

/**
 * The key under the board (#343): numbers are courts, the named ones by name, and S a singles court, when there's one.
 * "Numbers are courts: 1 is Astro 3 and 2 is Astro 4. S is a singles court."
 */
export function boardKey(draw: SocialDraw): string {
  const courts = new Map<number, Cell>();
  for (const game of draw.rounds.flatMap((round) => round.games)) {
    courts.set(Number(game.court), { court: Number(game.court), courtName: game.courtName, singles: game.singles });
  }
  const named = [...courts.values()]
    .filter((court) => court.courtName)
    .sort((a, b) => a.court - b.court)
    .map((court) => `${court.court} is ${court.courtName}`);
  const singles = [...courts.values()].some((court) => court.singles) ? " S is a singles court." : "";
  return `Numbers are courts${named.length > 0 ? `: ${andList(named)}` : ""}.${singles}`;
}

/**
 * The board (#343, design 2): everyone in the draw, one row each, and their court in each round, as a club's board
 * by the courts shows it. A court is its number in a blue square, or a ball-yellow outline with "S" for a singles
 * court; the member's own rows are in the ball's yellow, with a ball beside the name, so colour isn't the only sign;
 * an empty place is a muted, italic row. A screen reader hears each cell as the court's name ("Astro 4, singles"),
 * with its row's name and round. A night of many rounds scrolls sideways on its own, and takes focus to.
 */
export function SocialBoard({
  date,
  draw,
  yours,
}: {
  /** The week's date: the board's ids are by it, as the draw's are. */
  date: string;
  draw: SocialDraw;
  /** The member's own Players, by id: their rows are marked. */
  yours: ReadonlySet<string>;
}) {
  const caption = `board-${date}`;
  const rows = boardOf(draw);
  return (
    <div className="flex flex-col gap-3 rounded-md bg-[#123a2a] p-4 text-[#fff] shadow-card [&_:focus-visible]:outline-ball">
      <div role="region" aria-labelledby={caption} tabIndex={0} className="relative -mx-1 overflow-x-auto px-1">
        <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1 text-sm">
          <caption id={caption} className="pb-2 text-left text-sm font-bold tracking-[0.3em] text-ball uppercase">
            {/* Seen as the board's title; heard with what it holds, in one piece. */}
            <span aria-hidden="true">The board</span>
            <span className="sr-only">The board: everyone&apos;s court, round by round</span>
          </caption>
          <thead>
            <tr>
              <th scope="col" className="text-left text-xs font-semibold text-[#fff]/70">
                Name
              </th>
              {draw.rounds.map((round) => (
                <th key={Number(round.round)} scope="col" className="text-center text-xs font-semibold whitespace-nowrap text-[#fff]/70">
                  <span className="sr-only">Round {Number(round.round)}, </span>
                  {hhmm(round.startTime)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ place, cells }) => {
              const own = !place.empty && place.playerId !== null && yours.has(place.playerId);
              return (
                <tr key={Number(place.place)}>
                  <th
                    scope="row"
                    className={cx(
                      "min-w-24 pr-2 text-left break-words",
                      place.empty ? "font-normal text-[#fff]/60 italic" : own ? "font-bold text-ball" : "font-semibold",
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
                            {cell.court}
                            {cell.singles && <span className="text-[0.625rem]">S</span>}
                          </span>
                          <span className="sr-only">
                            {courtLabel(cell)}
                            {cell.singles && ", singles"}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#fff]/60">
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
      </div>
      <p className="text-xs text-[#fff]/70">{boardKey(draw)}</p>
    </div>
  );
}
