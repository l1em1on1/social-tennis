"use client";

// PROTOTYPE — throwaway (branch prototype/social-draw-courts). Never merge into main.
//
// Question: how should a Social's managers' week page look, in the members' chosen design (2: cards and the board)?
// Three structurally different designs, read-only, from the page's own data, each showing one name picked mid-swap.
//   M1 — One board for the night: the list and the draw are one table, in list order, a court per round.
//   M2 — Draw, List, Week tabs: the page in three tabs; the draw one round at a time, with a bench for who's waiting.
//   M3 — Planner: everything on one page, compact: each round's courts as cards, a slim list, adding behind a button.

import type { components } from "@/lib/api/schema";
import { cx } from "@/lib/cx";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
type Draw = Schemas["SocialSessionDraw"];
type Place = Schemas["SocialGamePlace"];
type Entry = Schemas["SocialListEntry"];
type Week = Schemas["GetSocialSessionResponse"];

const BOARD = "bg-[#123a2a]";

/** Who a place is, as the manager reads it. */
const nameOf = (place: Place) => (place.empty ? "Empty place" : (place.name ?? "Empty place"));
/** "L4 · M · R1200": level, gender, rating, as the list shows them to managers. */
function facts(entry: Entry) {
  const d = entry.details;
  if (entry.guest) return `Guest${d ? ` · R${d.rating}` : ""}`;
  if (!d) return "";
  return [d.level === null ? "No level" : `L${d.level}`, d.gender === "Male" ? "M" : d.gender === "Female" ? "F" : null, `R${d.rating}`]
    .filter(Boolean)
    .join(" · ");
}

/** Where each place plays, round by round: court and whether it's the singles court. */
function courtsByPlace(draw: Draw) {
  const at = new Map<number, { court: number; singles: boolean }[]>();
  draw.rounds.forEach((round, r) =>
    round.games.forEach((game) =>
      [...game.side1, ...game.side2].forEach((place) => {
        const row = at.get(Number(place.place)) ?? [];
        row[r] = { court: Number(game.court), singles: game.singles };
        at.set(Number(place.place), row);
      }),
    ),
  );
  return at;
}

/** The places in the draw, from round 1: who holds each, an empty place included. */
const placesOf = (draw: Draw) => (draw.rounds[0]?.games ?? []).flatMap((game) => [...game.side1, ...game.side2]);

function Status({ week, draw, waiting }: { week: Week; draw: Draw; waiting: Entry[] }) {
  const places = placesOf(draw);
  const empty = places.filter((place) => place.empty).length;
  const pill = "rounded-full px-2.5 py-0.5 text-xs font-bold";
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className={cx(pill, "bg-success-muted text-success")}>{week.status}</span>
      <span className={cx(pill, "bg-court text-court-fg")}>
        {Number(draw.doublesCourts) + Number(draw.singlesCourts)} courts · {draw.rounds.length} rounds
      </span>
      <span className={cx(pill, "bg-surface-muted")}>{places.length - empty} in the draw</span>
      {empty > 0 && <span className={cx(pill, "border-2 border-dashed border-warning bg-warning-muted text-warning")}>{empty} empty</span>}
      <span className={cx(pill, "bg-surface-muted")}>{waiting.length} waiting</span>
    </div>
  );
}

/**
 * The bar that says what's picked and what a second tap does. In the real page it would be pinned above the nav while
 * a name is picked; here it sits under the summary, so a still picture shows it.
 */
function PickedBar({ text }: { text: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0b1f3a] px-4 py-3 text-sm text-[#fff] shadow-xl">
      <span>{text}</span>
      <span className="shrink-0 rounded-md border border-[#fff]/40 px-2 py-1 text-xs font-semibold">Cancel</span>
    </div>
  );
}

// ─── M1: one board for the night ─────────────────────────────────────────────────────────────────────────────────────

export function ManageM1({ week, draw, ins, maybes }: { week: Week; draw: Draw; ins: Entry[]; maybes: Entry[] }) {
  const at = courtsByPlace(draw);
  const places = placesOf(draw);
  const held = new Map(places.filter((p) => !p.empty && p.entryId).map((p) => [p.entryId!, Number(p.place)]));
  const drawn = ins.filter((entry) => held.has(entry.id));
  const waiting = ins.filter((entry) => !held.has(entry.id));
  const empties = places.filter((place) => place.empty);
  const picked = { place: held.get(drawn[0]?.id ?? "") ?? -1, round: 1 };

  const cell = (place: number, r: number) => {
    const c = at.get(place)?.[r];
    if (!c) return null;
    const isPicked = picked.place === place && picked.round === r;
    return (
      <span
        className={cx(
          "inline-flex h-9 min-w-9 items-center justify-center rounded-md px-1 font-mono text-base font-bold",
          isPicked ? "bg-ball text-ball-fg ring-4 ring-ball/40" : c.singles ? "border-2 border-ball text-ball" : "bg-court text-[#fff]",
        )}
      >
        {c.court}
        {c.singles && <span className="text-[10px]">s</span>}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Status week={week} draw={draw} waiting={waiting} />
      <PickedBar text={`${drawn[0]?.name ?? "A name"} picked in round 2. Tap another court in round 2, or someone on the bench.`} />
      <section aria-label="The night" className={cx("rounded-xl p-3 text-[#fff] shadow-lg", BOARD)}>
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="text-sm font-bold tracking-[0.3em] text-ball uppercase">The night</h3>
          <span className="text-xs text-[#fff]/70">Tap two courts in a round to swap</span>
        </div>
        <table className="w-full border-separate border-spacing-y-1.5 text-sm">
          <thead>
            <tr className="text-xs text-[#fff]/70">
              <th className="w-6" />
              <th className="text-left font-semibold">In list order</th>
              {draw.rounds.map((round) => (
                <th key={String(round.round)} className="font-semibold">
                  {hhmm(round.startTime)}
                </th>
              ))}
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {drawn.map((entry, i) => (
              <tr key={entry.id}>
                <td className="text-xs text-[#fff]/60">{i + 1}</td>
                <th scope="row" className="max-w-28 pr-1 text-left font-semibold">
                  <span className="block truncate">{entry.name}</span>
                  <span className="block text-[11px] font-normal text-[#fff]/60">{facts(entry)}</span>
                </th>
                {draw.rounds.map((_, r) => (
                  <td key={r} className="text-center">
                    {cell(held.get(entry.id)!, r)}
                  </td>
                ))}
                <td className="text-center text-lg text-[#fff]/70">⋯</td>
              </tr>
            ))}
            {empties.map((place) => (
              <tr key={String(place.place)}>
                <td />
                <th scope="row" className="text-left">
                  <span className="rounded border-2 border-dashed border-ball px-1.5 py-0.5 text-xs font-semibold text-ball">Empty place</span>
                </th>
                {draw.rounds.map((_, r) => (
                  <td key={r} className="text-center">
                    {cell(Number(place.place), r)}
                  </td>
                ))}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 border-t border-[#fff]/15 pt-3">
          <p className="mb-2 text-xs font-bold tracking-[0.2em] text-ball uppercase">The bench</p>
          {waiting.length === 0 ? (
            <p className="text-xs text-[#fff]/70">Nobody&apos;s waiting. Add someone to fill the empty place.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {waiting.map((entry) => (
                <span key={entry.id} className="rounded-full bg-[#fff] px-3 py-1 text-xs font-semibold text-[#0b1f3a]">
                  {entry.name}
                </span>
              ))}
            </div>
          )}
          {maybes.length > 0 && (
            <p className="mt-2 text-xs text-[#fff]/60">Maybe: {maybes.map((entry) => entry.name).join(", ")}</p>
          )}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <span className="rounded-md border-2 border-court px-3 py-2 text-center text-sm font-semibold text-court">+ Add someone</span>
        <span className="rounded-md border-2 border-court px-3 py-2 text-center text-sm font-semibold text-court">Draw again</span>
      </div>
    </div>
  );
}

// ─── M2: Draw, List, Week tabs ───────────────────────────────────────────────────────────────────────────────────────

export function ManageM2({ week, draw, ins }: { week: Week; draw: Draw; ins: Entry[] }) {
  const round = draw.rounds[0];
  const holders = new Set(placesOf(draw).flatMap((place) => (place.entryId ? [place.entryId] : [])));
  const waiting = ins.filter((entry) => !holders.has(entry.id));
  const firstName = round.games[0]?.side1[0];
  const chip = (place: Place) => {
    const isPicked = firstName && place.place === firstName.place;
    return (
      <span
        className={cx(
          "block truncate rounded-lg px-2 py-2 text-center text-sm font-semibold",
          place.empty ? "border-2 border-dashed border-ball bg-[#000]/30 text-ball" : "bg-[#fff] text-[#0b1f3a]",
          isPicked && "bg-ball text-ball-fg ring-4 ring-ball/40",
        )}
      >
        {nameOf(place)}
        {place.guest && <span className="font-normal opacity-70"> · G</span>}
      </span>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" className="grid grid-cols-3 rounded-xl bg-surface-muted p-1 text-sm font-bold">
        <span className="rounded-lg bg-court py-2 text-center text-court-fg">Draw</span>
        <span className="py-2 text-center">List ({ins.length})</span>
        <span className="py-2 text-center">Week</span>
      </div>
      <Status week={week} draw={draw} waiting={waiting} />
      <PickedBar text={`${firstName ? nameOf(firstName) : "A name"} picked. Tap who to swap with in round 1, or someone on the bench.`} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {draw.rounds.map((r, i) => (
          <span
            key={String(r.round)}
            className={cx(
              "flex shrink-0 flex-col items-center rounded-lg border-2 px-3 py-1 leading-tight",
              i === 0 ? "border-court bg-court text-court-fg" : "border-border bg-surface",
            )}
          >
            <span className="text-xs font-semibold uppercase">Round {r.round}</span>
            <span className="text-lg font-black">{hhmm(r.startTime)}</span>
          </span>
        ))}
      </div>
      {round.games.map((game) => (
        <div key={String(game.court)} className="rounded-xl border-l-8 border-ball bg-court p-3 text-court-fg shadow-md">
          <p className="mb-2 flex items-center justify-between text-lg font-black">
            Court {game.court}
            {game.singles && <span className="rounded-full bg-ball px-2 text-xs text-ball-fg">singles</span>}
          </p>
          <div className={cx("grid gap-2", game.side1.length > 1 && "grid-cols-2")}>{game.side1.map((p, i) => <span key={i}>{chip(p)}</span>)}</div>
          <p className="my-1 text-center text-xs font-bold opacity-80">v</p>
          <div className={cx("grid gap-2", game.side2.length > 1 && "grid-cols-2")}>{game.side2.map((p, i) => <span key={i}>{chip(p)}</span>)}</div>
        </div>
      ))}
      <div className={cx("rounded-xl p-3 text-[#fff]", BOARD)}>
        <p className="mb-2 text-xs font-bold tracking-[0.2em] text-ball uppercase">The bench</p>
        {waiting.length === 0 ? (
          <p className="text-xs text-[#fff]/70">Nobody&apos;s waiting. Add someone on the List tab.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {waiting.map((entry) => (
              <span key={entry.id} className="rounded-full bg-[#fff] px-3 py-1 text-xs font-semibold text-[#0b1f3a]">
                {entry.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── M3: the planner, all on one page ────────────────────────────────────────────────────────────────────────────────

export function ManageM3({ week, draw, ins, maybes }: { week: Week; draw: Draw; ins: Entry[]; maybes: Entry[] }) {
  const holders = new Set(placesOf(draw).flatMap((place) => (place.entryId ? [place.entryId] : [])));
  const waiting = ins.filter((entry) => !holders.has(entry.id));
  const pickedPlace = draw.rounds[1]?.games[0]?.side2[0]?.place;
  const name = (place: Place, r: number) => (
    <span
      className={cx(
        "block truncate rounded-md px-1.5 py-1 text-center text-xs font-semibold",
        place.empty ? "border-2 border-dashed border-ball text-ball" : "bg-[#fff] text-[#0b1f3a]",
        r === 1 && place.place === pickedPlace && "bg-ball text-ball-fg ring-2 ring-[#fff]",
      )}
    >
      {nameOf(place)}
    </span>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-xl bg-surface p-3 shadow-card">
        <div>
          <p className="text-xs font-semibold text-fg-muted uppercase">This week</p>
          <p className="text-sm font-semibold">
            {week.status} · {Number(week.courts)} courts · {week.format === "FullRedraw" ? "Full redraw" : week.format}
          </p>
        </div>
        <span className="rounded-md border border-border px-3 py-1.5 text-sm font-semibold">Change ⋯</span>
      </div>
      <Status week={week} draw={draw} waiting={waiting} />
      <PickedBar text={`${nameOf(draw.rounds[1]?.games[0]?.side2[0] ?? ({ empty: true } as Place))} picked in round 2. Tap who to swap with.`} />

      {draw.rounds.map((round, r) => (
        <section key={String(round.round)} className="flex flex-col gap-2">
          <h3 className="flex items-baseline justify-between">
            <span className="text-xl font-black">Round {round.round}</span>
            <span className="rounded-full bg-ball px-3 py-0.5 text-sm font-bold text-ball-fg">{hhmm(round.startTime)}</span>
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {round.games.map((game) => (
              <div key={String(game.court)} className="flex flex-col gap-1 rounded-xl border-l-4 border-ball bg-court p-2 text-court-fg">
                <p className="text-xs font-bold uppercase">
                  Court {game.court}
                  {game.singles && " · singles"}
                </p>
                {game.side1.map((p, i) => (
                  <span key={i}>{name(p, r)}</span>
                ))}
                <p className="text-center text-[10px] font-bold opacity-80">v</p>
                {game.side2.map((p, i) => (
                  <span key={i}>{name(p, r)}</span>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="rounded-xl bg-surface p-3 shadow-card">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="text-lg font-black">The list ({ins.length})</h3>
          <span className="text-xs text-fg-muted">Drag ≡ to sort</span>
        </div>
        <ol className="divide-y divide-border">
          {ins.map((entry, i) => (
            <li key={entry.id} className="flex items-center gap-2 py-2">
              <span className="w-5 text-xs text-fg-muted">{i + 1}</span>
              <span className="text-lg text-fg-muted">≡</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{entry.name}</span>
                <span className="block text-xs text-fg-muted">
                  {facts(entry)}
                  {!holders.has(entry.id) && " · waiting"}
                </span>
              </span>
              <span className="text-lg text-fg-muted">⋯</span>
            </li>
          ))}
        </ol>
        {maybes.length > 0 && <p className="mt-2 text-xs text-fg-muted">Maybe: {maybes.map((entry) => entry.name).join(", ")}</p>}
        <span className="mt-3 block rounded-md border-2 border-court px-3 py-2 text-center text-sm font-semibold text-court">
          + Add a member or a guest
        </span>
      </section>
    </div>
  );
}

export function SocialManagePrototype({
  variant,
  week,
}: {
  variant: string;
  week: Week;
}) {
  const draw = week.draw;
  if (!draw) return null;
  const ins = [...week.list.playing, ...week.list.waiting];
  if (variant === "M1") return <ManageM1 week={week} draw={draw} ins={ins} maybes={week.list.maybes} />;
  if (variant === "M2") return <ManageM2 week={week} draw={draw} ins={ins} />;
  if (variant === "M3") return <ManageM3 week={week} draw={draw} ins={ins} maybes={week.list.maybes} />;
  return null;
}
