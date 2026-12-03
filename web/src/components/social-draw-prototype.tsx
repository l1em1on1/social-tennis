"use client";

// PROTOTYPE — throwaway (branch prototype/social-draw-courts). Never merge into main.
//
// Question: what should a member's view of a week's draw look like, so it reads like tennis courts and not a list?
// Three structurally different variants of the members' week page (`/socials/[socialId]/weeks/[date]`), switched by
// `?variant=` (A, B, C; `now` is the page as it is), read-only, from the page's own data.
//   A — Court diagrams: every round, each game drawn on a court seen from above.
//   B — Your night, then the board: your rounds as cards to swipe, then a scoreboard of everyone's court each round.
//   C — The courts, round by round: the club's courts side by side, one round at a time, with a round picker.

import { useState } from "react";
import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
type Draw = Schemas["SocialSessionDraw"];
type Place = Schemas["SocialGamePlace"];
type Game = Schemas["SocialDrawGame"];
type Player = Schemas["SocialSessionPlayer"];

/** The surround of a hard court: green, as the blue court sits in it. */
const SURROUND = "bg-[#2f7a55]";
const LINE = "absolute bg-[#fff]/90";

const isYours = (place: Place, yours: Set<string>) => !place.empty && !!place.playerId && yours.has(place.playerId);

/** "Pat Visitor" → "Pat V.": what fits a court's quarter on a phone. */
function shortName(name: string | null) {
  if (!name) return "Empty";
  const [first, ...rest] = name.split(" ");
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
}

const said = (places: Place[]) => places.map((place) => (place.empty ? "an empty place" : place.name)).join(" and ");
const gameLabel = (game: Game) =>
  `Court ${game.court}${game.singles ? ", singles" : ""}: ${said(game.side1)} against ${said(game.side2)}`;

/** A name on court: a white chip, yours in the ball's yellow, an empty place dashed. */
function Chip({ place, yours, short = false }: { place: Place; yours: Set<string>; short?: boolean }) {
  if (place.empty) {
    return (
      <span className="block rounded-full border-2 border-dashed border-ball bg-[#000]/40 px-2 py-0.5 text-center text-xs font-semibold text-[#fff]">
        Empty
      </span>
    );
  }
  return (
    <span
      className={cx(
        "block truncate rounded-full px-2 py-0.5 text-center text-xs font-semibold shadow-md",
        isYours(place, yours) ? "bg-ball text-ball-fg ring-2 ring-[#fff]" : "bg-[#fff] text-[#0b1f3a]",
      )}
    >
      {short ? shortName(place.name) : place.name}
      {place.guest && <span className="font-normal"> · guest</span>}
    </span>
  );
}

// ─── A: court diagrams ───────────────────────────────────────────────────────────────────────────────────────────────

/** A court across the screen, net down the middle: one side's names left of it, the other's right. */
function LandscapeCourt({ game, yours }: { game: Game; yours: Set<string> }) {
  const at = (side: Place[], left: string) =>
    side.length === 1
      ? [<div key={0} className={cx("absolute top-1/2 w-[44%] -translate-x-1/2 -translate-y-1/2", left)}><Chip place={side[0]} yours={yours} /></div>]
      : side.map((place, i) => (
          <div key={i} className={cx("absolute w-[44%] -translate-x-1/2 -translate-y-1/2", left, i === 0 ? "top-[31%]" : "top-[69%]")}>
            <Chip place={place} yours={yours} />
          </div>
        ));
  return (
    <div className={cx("rounded-lg p-3", SURROUND)}>
      <div role="img" aria-label={gameLabel(game)} className="relative aspect-[2.17/1] bg-court">
        <div aria-hidden="true">
          <div className="absolute inset-0 border-2 border-[#fff]/90" />
          <div className={cx(LINE, "inset-x-0 top-[12.5%] h-0.5")} />
          <div className={cx(LINE, "inset-x-0 bottom-[12.5%] h-0.5")} />
          <div className={cx(LINE, "top-[12.5%] bottom-[12.5%] left-[23%] w-0.5")} />
          <div className={cx(LINE, "top-[12.5%] right-[23%] bottom-[12.5%] w-0.5")} />
          <div className={cx(LINE, "top-1/2 right-[23%] left-[23%] h-0.5")} />
          <div className="absolute -top-2 -bottom-2 left-1/2 w-1 -translate-x-1/2 rounded bg-[#fff] shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
        </div>
        <div aria-hidden="true">
          {at(game.side1, "left-1/4")}
          {at(game.side2, "left-3/4")}
        </div>
      </div>
    </div>
  );
}

export function VariantA({ draw, yours }: { draw: Draw; yours: Set<string> }) {
  return (
    <div className="flex flex-col gap-6">
      {draw.rounds.map((round) => (
        <section key={String(round.round)} aria-label={`Round ${round.round}`} className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-black">Round {round.round}</h3>
            <span className="rounded-full bg-ball px-3 py-0.5 text-sm font-bold text-ball-fg">{hhmm(round.startTime)}</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {round.games.map((game) => (
              <figure key={String(game.court)} className="flex flex-col gap-1">
                <figcaption className="flex items-center gap-2 text-sm font-semibold">
                  <span className="inline-flex size-6 items-center justify-center rounded bg-court text-court-fg">{game.court}</span>
                  Court {game.court}
                  {game.singles && <span className="rounded-full bg-surface-muted px-2 text-xs">singles</span>}
                </figcaption>
                <LandscapeCourt game={game} yours={yours} />
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ─── B: your night, then the board ───────────────────────────────────────────────────────────────────────────────────

function MiniCourt() {
  return (
    <span aria-hidden="true" className="relative inline-block h-4 w-7 rounded-[2px] border border-[#fff]/80 bg-court">
      <span className="absolute inset-y-0 left-1/2 w-px bg-[#fff]" />
    </span>
  );
}

export function VariantB({ draw, players, yours }: { draw: Draw; players: Player[]; yours: Set<string> }) {
  // Who's on which court each round: one row per place in the draw, by name.
  const rows = new Map<number, { place: Place; courts: { court: number; singles: boolean }[] }>();
  draw.rounds.forEach((round, r) =>
    round.games.forEach((game) =>
      [...game.side1, ...game.side2].forEach((place) => {
        const row = rows.get(Number(place.place)) ?? { place, courts: [] };
        row.courts[r] = { court: Number(game.court), singles: game.singles };
        rows.set(Number(place.place), row);
      }),
    ),
  );
  const board = [...rows.values()].sort((a, b) => (a.place.name ?? "~").localeCompare(b.place.name ?? "~"));

  return (
    <div className="flex flex-col gap-6">
      {players
        .filter((player) => player.rounds.length > 0)
        .map((player) => (
          <section key={player.playerId} aria-label={`${player.name}'s night`} className="flex flex-col gap-2">
            <h3 className="text-xl font-black">{player.name}&apos;s night</h3>
            <ol className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2">
              {player.rounds.map((round) => (
                <li
                  key={String(round.round)}
                  className="flex w-[72%] shrink-0 snap-start flex-col gap-2 rounded-xl border-l-8 border-ball bg-court p-4 text-court-fg shadow-md md:w-56"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-black">{hhmm(round.startTime)}</span>
                    <span className="text-xs font-semibold tracking-wider uppercase opacity-80">Round {round.round}</span>
                  </div>
                  <p className="flex items-center gap-2 text-lg font-bold">
                    <MiniCourt /> Court {round.court}
                    {round.singles && <span className="rounded-full bg-ball px-2 text-xs text-ball-fg">singles</span>}
                  </p>
                  {round.partner && <p className="text-sm">with {round.partner.empty ? "an empty place" : round.partner.name}</p>}
                  <p className="text-sm">v {round.opponents.map((o) => (o.empty ? "an empty place" : o.name)).join(" & ")}</p>
                </li>
              ))}
            </ol>
          </section>
        ))}

      <section aria-label="The board" className="rounded-xl bg-[#123a2a] p-4 text-[#fff] shadow-lg">
        <h3 className="mb-3 text-sm font-bold tracking-[0.3em] text-ball uppercase">The board</h3>
        <table className="w-full border-separate border-spacing-y-1 text-sm">
          <caption className="sr-only">Who&apos;s on which court, each round</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left text-xs font-semibold text-[#fff]/70">
                Player
              </th>
              {draw.rounds.map((round) => (
                <th key={String(round.round)} scope="col" className="text-center text-xs font-semibold text-[#fff]/70">
                  {hhmm(round.startTime)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board.map(({ place, courts }) => (
              <tr key={String(place.place)}>
                <th
                  scope="row"
                  className={cx("max-w-28 truncate pr-2 text-left font-semibold", isYours(place, yours) ? "text-ball" : "text-[#fff]")}
                >
                  {place.empty ? <span className="text-[#fff]/60 italic">Empty place</span> : place.name}
                </th>
                {courts.map((at, r) => (
                  <td key={r} className="text-center">
                    <span
                      className={cx(
                        "inline-flex h-7 min-w-7 items-center justify-center rounded px-1 font-mono text-base font-bold",
                        at.singles
                          ? "border-2 border-ball text-ball"
                          : isYours(place, yours)
                            ? "bg-ball text-ball-fg"
                            : "bg-court text-[#fff]",
                      )}
                    >
                      {at.court}
                      {at.singles && <span className="text-[10px]">S</span>}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-[#fff]/70">Numbers are courts. S is a singles court.</p>
      </section>
    </div>
  );
}

// ─── C: the courts, round by round ───────────────────────────────────────────────────────────────────────────────────

/** A court seen from the end: net across, one side's names above it, the other's below. */
function PortraitCourt({ game, yours }: { game: Game; yours: Set<string> }) {
  const at = (side: Place[], top: string) =>
    side.length === 1
      ? [<div key={0} className={cx("absolute left-1/2 w-[80%] -translate-x-1/2 -translate-y-1/2", top)}><Chip place={side[0]} yours={yours} short /></div>]
      : side.map((place, i) => (
          <div key={i} className={cx("absolute w-[49%] -translate-x-1/2 -translate-y-1/2 [&>span]:px-1", top, i === 0 ? "left-[26%]" : "left-[74%]")}>
            <Chip place={place} yours={yours} short />
          </div>
        ));
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-2xl leading-none font-black text-[#fff] drop-shadow">{game.court}</span>
      <div role="img" aria-label={gameLabel(game)} className="relative aspect-[1/1.8] w-full bg-court">
        <div aria-hidden="true">
          <div className="absolute inset-0 border-2 border-[#fff]/90" />
          <div className={cx(LINE, "inset-y-0 left-[12.5%] w-0.5")} />
          <div className={cx(LINE, "inset-y-0 right-[12.5%] w-0.5")} />
          <div className={cx(LINE, "top-[23%] right-[12.5%] left-[12.5%] h-0.5")} />
          <div className={cx(LINE, "right-[12.5%] bottom-[23%] left-[12.5%] h-0.5")} />
          <div className={cx(LINE, "top-[23%] bottom-[23%] left-1/2 w-0.5")} />
          <div className="absolute top-1/2 -right-2 -left-2 h-1 -translate-y-1/2 rounded bg-[#fff] shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
        </div>
        <div aria-hidden="true">
          {at(game.side1, "top-[33%]")}
          {at(game.side2, "top-[67%]")}
        </div>
      </div>
      {game.singles && <span className="text-xs font-bold tracking-wider text-ball uppercase">Singles</span>}
    </div>
  );
}

export function VariantC({ draw, players, yours }: { draw: Draw; players: Player[]; yours: Set<string> }) {
  const [at, setAt] = useState(0);
  const round = draw.rounds[at];
  const mine = players.flatMap((player) => {
    const r = player.rounds.find((x) => Number(x.round) === Number(round.round));
    return r ? [{ player, r }] : [];
  });
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Rounds" className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {draw.rounds.map((r, i) => (
          <button
            key={String(r.round)}
            type="button"
            role="tab"
            aria-selected={i === at}
            onClick={() => setAt(i)}
            className={cx(
              "flex shrink-0 flex-col items-center rounded-lg border-2 px-3 py-1 leading-tight",
              i === at ? "border-court bg-court text-court-fg" : "border-border bg-surface",
            )}
          >
            <span className="text-xs font-semibold uppercase">Round {r.round}</span>
            <span className="text-lg font-black">{hhmm(r.startTime)}</span>
          </button>
        ))}
      </div>

      {mine.map(({ player, r }) => (
        <p key={player.playerId} className="rounded-lg bg-ball px-3 py-2 text-sm font-semibold text-ball-fg">
          {player.name}: Court {r.court}
          {r.partner && <>, with {r.partner.empty ? "an empty place" : r.partner.name}</>}, v{" "}
          {r.opponents.map((o) => (o.empty ? "an empty place" : o.name)).join(" & ")}
        </p>
      ))}

      <div className={cx("rounded-xl p-3", SURROUND)} role="tabpanel" aria-label={`Round ${round.round}`}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {round.games.map((game) => (
            <PortraitCourt key={String(game.court)} game={game} yours={yours} />
          ))}
        </div>
      </div>

      <div className="flex justify-between">
        <button
          type="button"
          disabled={at === 0}
          onClick={() => setAt(at - 1)}
          className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-40"
        >
          ← Round {Number(round.round) - 1 || ""}
        </button>
        <button
          type="button"
          disabled={at === draw.rounds.length - 1}
          onClick={() => setAt(at + 1)}
          className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-40"
        >
          Round {at === draw.rounds.length - 1 ? "" : Number(round.round) + 1} →
        </button>
      </div>
    </div>
  );
}

// ─── D: the order of play ────────────────────────────────────────────────────────────────────────────────────────────

/** "Pat Visitor" → "P. Visitor", as a club's order of play prints names. */
function boardName(place: Place) {
  if (place.empty || !place.name) return "Empty place";
  const parts = place.name.split(" ");
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(" ")}` : parts[0];
}

/** The courtside noticeboard: every round, each court a line, names as a club prints them. */
export function VariantD({ draw, yours, title }: { draw: Draw; yours: Set<string>; title: string }) {
  const side = (places: Place[]) =>
    places.map((place, i) => (
      <span key={i}>
        {i > 0 && <span className="text-[#fff]/60"> / </span>}
        <span className={cx(isYours(place, yours) && "rounded-sm bg-ball px-1 text-ball-fg", place.empty && "text-[#fff]/60 italic")}>
          {boardName(place)}
        </span>
        {place.guest && <span className="text-xs text-[#fff]/60"> (G)</span>}
      </span>
    ));
  return (
    <div className="overflow-hidden rounded-lg border-4 border-[#0d2a1e] bg-[#123a2a] text-[#fff] shadow-lg">
      <div className="border-b-4 border-ball px-4 py-3 text-center">
        <p className="font-display text-3xl leading-none font-extrabold tracking-wide uppercase">Order of play</p>
        <p className="mt-1 text-xs tracking-[0.25em] text-[#fff]/70 uppercase">{title}</p>
      </div>
      <ol className="divide-y-2 divide-[#0d2a1e]">
        {draw.rounds.map((round) => (
          <li key={String(round.round)} className="px-4 py-3">
            <p className="mb-2 flex items-baseline justify-between font-display text-lg font-extrabold tracking-wider text-ball uppercase">
              <span>Round {round.round}</span>
              <span>{round.round === draw.rounds[0].round ? "Starts" : "Not before"} {hhmm(round.startTime)}</span>
            </p>
            <ul className="flex flex-col gap-2">
              {round.games.map((game) => (
                <li key={String(game.court)} className="flex items-start gap-3">
                  <span className="flex w-16 shrink-0 flex-col items-center rounded-sm border-2 border-[#fff]/80 py-0.5 font-display leading-none font-extrabold uppercase">
                    <span className="text-[10px] tracking-widest">Court</span>
                    <span className="text-2xl">{game.court}</span>
                  </span>
                  <span className="min-w-0 font-display text-base leading-snug font-bold tracking-wide uppercase">
                    <span className="block">{side(game.side1)}</span>
                    <span className="block text-xs text-[#fff]/60">{game.singles ? "v · singles" : "v"}</span>
                    <span className="block">{side(game.side2)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SocialDrawPrototype({
  variant,
  draw,
  players,
  title,
}: {
  variant: string;
  draw: Draw;
  players: Player[];
  title: string;
}) {
  const yours = new Set(players.map((player) => player.playerId));
  if (variant === "D") return <VariantD draw={draw} yours={yours} title={title} />;
  if (variant === "A") return <VariantA draw={draw} yours={yours} />;
  if (variant === "B") return <VariantB draw={draw} players={players} yours={yours} />;
  if (variant === "C") return <VariantC draw={draw} players={players} yours={yours} />;
  return null;
}
