import type { components } from "@/lib/api/schema";
import { formatShortDay } from "@/lib/dates";
import { isMatchTiebreak } from "@/lib/score";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
export type Challenge = Schemas["ChallengeView"];
type ChallengePlayer = Schemas["ChallengePlayerView"];

export const namesOn = ({ players }: Pick<Challenge, "players">, side: 1 | 2): string[] =>
  players.filter((player) => player.side === side).map((player) => player.name);

/** "Una" or "Ann & Bob", Side 1's first. */
export const sidesOf = (challenge: Pick<Challenge, "players">): [string, string] => [
  namesOn(challenge, 1).join(" & "),
  namesOn(challenge, 2).join(" & "),
];

export const sideOf = ({ players }: Challenge, playerId: string): 1 | 2 =>
  players.find((player) => player.playerId === playerId)?.side === 2 ? 2 : 1;

/** Until its day has passed or it's scored: then nobody moves it or calls it off. */
export const isStillToPlay = ({ state, date, today, score }: Challenge): boolean =>
  (state === "Waiting" || state === "On") && date >= today && !score;

/** From its day, by either side, until a score is approved. */
export const canBeScored = ({ state, date, today, score }: Challenge): boolean =>
  state === "On" && date <= today && score?.status !== "Approved";

/** Whichever of the signed-in User's Players acts in it: the Acting Player, if they're in it. */
export function yoursIn({ players }: Challenge, actingId: string | undefined): ChallengePlayer {
  const yours = players.filter((player) => player.isYours);
  return yours.find((player) => player.playerId === actingId) ?? yours[0];
}

/** The signed-in User's Player whom the other side's score waits for. */
export const yoursToConfirm = ({ players, score }: Challenge): ChallengePlayer | undefined =>
  score && score.status !== "Approved" ? players.find((player) => player.isYours && player.side !== score.enteredSide) : undefined;

export const shownSetsOf = (sets: Schemas["ScoreSet"][], format: Schemas["ScoreFormat"] | null): Schemas["SetScore"][] =>
  sets.map((set, index) => ({ ...set, matchTiebreak: format !== null && isMatchTiebreak(format, index) }));

export const setsOf = ({ score, scoreFormat }: Challenge): Schemas["SetScore"][] => shownSetsOf(score?.sets ?? [], scoreFormat);

/** The signed-in User's Players who haven't answered: one yes is for all of them. */
export const yoursToAnswer = ({ state, players }: Challenge): ChallengePlayer[] =>
  state === "Waiting" ? players.filter((player) => player.isYours && !player.hasAccepted) : [];

/** "Tue 5 Jan, 18:30 · 6 - astro" */
export const describeWhen = ({ date, startTime, court }: Pick<Challenge, "date" | "startTime" | "court">): string =>
  `${formatShortDay(date)}${startTime ? `, ${hhmm(startTime)}` : ""}${court ? ` · ${court}` : ""}`;
