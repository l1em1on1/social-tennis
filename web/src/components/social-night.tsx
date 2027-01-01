import { socialDrawWords as words } from "@/words/social-draw";
import type { ReactNode } from "react";
import { SocialScoreSheet } from "@/components/social-score-sheet";
import type { components } from "@/lib/api/schema";
import { courtLabel, inTheRiver, nameInDraw, resultFor, type DrawPlace, type PlayerRound, type SocialDraw } from "@/lib/social";
import { NightRow } from "./social-night-row";
import { hhmm } from "@/lib/times";
import { versusWord } from "@/words/controls";

type YourPlayer = components["schemas"]["SocialSessionPlayer"];

type Scoring = { socialId: string; date: string; draw: Pick<SocialDraw, "format" | "doublesCourts" | "singlesCourts"> };

/** Decorative. */
function CourtMark(): ReactNode {
  return (
    <span aria-hidden="true" className="relative inline-block h-4 w-7 shrink-0 rounded-[2px] border border-court-fg/80">
      <span className="absolute inset-y-0 left-1/2 w-px bg-court-fg/80" />
    </span>
  );
}

/**
 * "v" is heard as "against". It's about 72% of a phone, so the next card shows
 * at its edge.
 */
function RoundCard({ player, round, scoring }: { player: YourPlayer; round: PlayerRound; scoring?: Scoring }): ReactNode {
  const court = courtLabel(round);
  const own: DrawPlace = { place: 0, entryId: null, playerId: player.playerId, name: player.name, guest: false, empty: false };
  const ours = round.partner ? [own, round.partner] : [own];
  const mine = round.side === 1;
  return (
    <li className="flex shrink-0 grow basis-[min(72%,14.5rem)] snap-start flex-col gap-2 rounded-md border-l-8 border-ball bg-court p-4 text-court-fg shadow-card">
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-3xl leading-none font-black">{hhmm(round.startTime)}</span>{" "}
        <span className="text-xs font-semibold tracking-wider text-court-muted uppercase">
          {words.roundPrefix}
          {round.round}
        </span>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-bold">
        <CourtMark />
        <span className="min-w-0 break-words">{court}</span>
        {round.singles && (
          <>
            {" "}
            <span className="rounded-full bg-ball px-2 text-xs text-ball-fg">{words.singles}</span>
          </>
        )}
      </p>
      {round.partner && <p className="text-sm break-words">{words.partner(nameInDraw(round.partner))}</p>}
      <p className="text-sm break-words">
        <span aria-hidden="true">{versusWord}</span>
        <span className="sr-only">{words.against}</span> {round.opponents.map(nameInDraw).join(" & ")}
      </p>
      {/* At the foot of the card, so the row's scores and buttons are in line. */}
      {(round.score || (scoring && round.canScore)) && (
        <div className="mt-auto flex flex-col gap-2">
          {round.score && <p className="font-mono text-lg font-black">{resultFor(round.score, round.side)}</p>}
          {scoring && round.canScore && (
            <div className="mt-2">
              <SocialScoreSheet
                socialId={scoring.socialId}
                date={scoring.date}
                manage={false}
                round={round.round}
                court={court}
                game={{ id: round.gameId, side1: mine ? ours : round.opponents, side2: mine ? round.opponents : ours, score: round.score }}
                river={inTheRiver(scoring.draw, round.court)}
                triggerClassName="w-full"
                whose={player.playerId}
              />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function SocialNight({ players, scoring }: { players: YourPlayer[]; scoring?: Scoring }): ReactNode {
  return players
    .filter((player) => player.rounds.length > 0)
    .map((player) => (
      <NightRow key={player.playerId} id={`night-${player.playerId}`} name={player.name}>
        {player.rounds.map((round) => (
          <RoundCard key={round.round} player={player} round={round} scoring={scoring} />
        ))}
      </NightRow>
    ));
}
