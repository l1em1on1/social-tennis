import type { components } from "@/lib/api/schema";
import type { Challenge } from "@/lib/challenges";

type Schemas = components["schemas"];

const id = (n: number): string => `00000000-0000-4000-8000-0000000000d${n}`;
export const CHALLENGE_ID = id(0);
export const CLUB_ID = id(1);
export const [ALEX, SAM, JO, NIA] = ["Alex Morgan", "Sam Morgan", "Jo Bennett", "Nia Brooks"].map((name, index) => ({
  playerId: id(index + 2),
  name,
}));

export const CANDIDATES: Schemas["ChallengeCandidate"][] = [
  { ...JO, level: 4 },
  { ...NIA, level: 3 },
  { ...SAM, level: null },
];

type Player = Challenge["players"][number];
const on = (side: 1 | 2, player: typeof ALEX, rest: Partial<Player> = {}): Player => ({
  ...player,
  side,
  hasAccepted: true,
  isYours: false,
  ...rest,
});

/** Jo has challenged Alex, whose login it is. */
export const ASKED: Challenge = {
  id: CHALLENGE_ID,
  clubId: CLUB_ID,
  clubName: "Riverside Tennis Club",
  kind: "Friendly",
  state: "Waiting",
  date: "2026-11-25",
  startTime: "18:30:00",
  court: "6 - astro",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  createdById: JO.playerId,
  endedById: null,
  players: [on(1, JO), on(2, ALEX, { isYours: true, hasAccepted: false })],
  today: "2026-11-20",
  timeZone: "Europe/London",
  score: null,
};

/** Alex and Sam, on one login, against Jo and Nia. */
export const FAMILY_ASKED: Challenge = {
  ...ASKED,
  scoreFormat: null,
  players: [on(1, JO), on(1, NIA), on(2, ALEX, { isYours: true, hasAccepted: false }), on(2, SAM, { isYours: true, hasAccepted: false })],
};

export const ACCEPTED: Challenge = {
  ...ASKED,
  kind: "Private",
  state: "On",
  startTime: null,
  court: null,
  players: [on(1, ALEX, { isYours: true }), on(2, JO)],
  createdById: ALEX.playerId,
};

export const WAITING: Challenge = {
  ...ACCEPTED,
  state: "Waiting",
  players: [on(1, ALEX, { isYours: true }), on(2, JO, { hasAccepted: false })],
};
