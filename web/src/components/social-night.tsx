import type { components } from "@/lib/api/schema";
import { courtLabel, nameInDraw, type PlayerRound } from "@/lib/social";
import { NightRow } from "./social-night-row";
import { hhmm } from "@/lib/times";

type YourPlayer = components["schemas"]["SocialSessionPlayer"];

/** A court seen from above, net down the middle: a small mark beside a court's name. Decorative. */
function CourtMark() {
  return (
    <span aria-hidden="true" className="relative inline-block h-4 w-7 shrink-0 rounded-[2px] border border-court-fg/80">
      <span className="absolute inset-y-0 left-1/2 w-px bg-court-fg/80" />
    </span>
  );
}

/**
 * One round on a card (#343): its time in large type and the round, the court by its name (#120) with "singles" when
 * it is, then who with and who against. "v" is heard as "against". It grows to share the row with the others while
 * they all fit (owner's review of #347): about 72% of a phone, so the next card shows at its edge, and two to a row
 * beside the list on a wide screen.
 */
function RoundCard({ round }: { round: PlayerRound }) {
  return (
    <li className="flex shrink-0 grow basis-[min(72%,14.5rem)] snap-start flex-col gap-2 rounded-md border-l-8 border-ball bg-court p-4 text-court-fg shadow-card">
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-3xl leading-none font-black">{hhmm(round.startTime)}</span>{" "}
        <span className="text-xs font-semibold tracking-wider text-court-muted uppercase">Round {Number(round.round)}</span>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-bold">
        <CourtMark />
        <span className="min-w-0 break-words">{courtLabel(round)}</span>
        {round.singles && (
          <>
            {" "}
            <span className="rounded-full bg-ball px-2 text-xs text-ball-fg">singles</span>
          </>
        )}
      </p>
      {round.partner && <p className="text-sm break-words">with {nameInDraw(round.partner)}</p>}
      <p className="text-sm break-words">
        <span aria-hidden="true">v</span>
        <span className="sr-only">against</span> {round.opponents.map(nameInDraw).join(" & ")}
      </p>
    </li>
  );
}

/**
 * Your night (#343, design 2): for each of the member's Players in the draw, their rounds as cards, from the first, in
 * a row that scrolls when they don't all fit (`NightRow`). It answers "where am I next?" before the board does.
 */
export function SocialNight({ players }: { players: YourPlayer[] }) {
  return players
    .filter((player) => player.rounds.length > 0)
    .map((player) => (
      <NightRow key={player.playerId} id={`night-${player.playerId}`} name={player.name}>
        {player.rounds.map((round) => (
          <RoundCard key={Number(round.round)} round={round} />
        ))}
      </NightRow>
    ));
}
