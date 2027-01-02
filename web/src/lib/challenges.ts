import type { components } from "@/lib/api/schema";
import { formatShortDay } from "@/lib/dates";
import { hhmm } from "@/lib/times";

type Schemas = components["schemas"];
export type Challenge = Schemas["ChallengeView"];
type ChallengePlayer = Schemas["ChallengePlayerView"];

export const namesOn = ({ players }: Challenge, side: 1 | 2): string[] =>
  players.filter((player) => player.side === side).map((player) => player.name);

/** Until its day has passed: then nobody moves it or calls it off. */
export const isStillToPlay = ({ state, date, today }: Challenge): boolean => (state === "Waiting" || state === "On") && date >= today;

/** The signed-in User's Players who haven't answered: one yes is for all of them. */
export const yoursToAnswer = ({ state, players }: Challenge): ChallengePlayer[] =>
  state === "Waiting" ? players.filter((player) => player.isYours && !player.hasAccepted) : [];

/** "Tue 5 Jan, 18:30 · 6 - astro" */
export const describeWhen = ({ date, startTime, court }: Pick<Challenge, "date" | "startTime" | "court">): string =>
  `${formatShortDay(date)}${startTime ? `, ${hhmm(startTime)}` : ""}${court ? ` · ${court}` : ""}`;
