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

const score = (first: number, second: number, rest: Partial<NonNullable<Challenge["score"]>> = {}): NonNullable<Challenge["score"]> => ({
  sets: [{ first, second, firstTiebreak: null, secondTiebreak: null }],
  winner: first === second ? null : first > second ? 1 : 2,
  retired: false,
  enteredSide: 1,
  enteredById: ALEX.playerId,
  status: "Waiting",
  answerBy: "2026-11-28T20:15:00Z",
  version: 7,
  ...rest,
});

/** Alex v Jo, best of three, on its day. */
export const TO_SCORE: Challenge = { ...ACCEPTED, today: ACCEPTED.date };
/** Alex v Jo, for games won, on its day. */
export const GAMES_TO_SCORE: Challenge = { ...TO_SCORE, scoreFormat: null };
/** Alex has put it in. */
export const SCORED: Challenge = { ...GAMES_TO_SCORE, score: score(12, 9) };
/** Jo has, and asks Alex. */
export const TO_CONFIRM: Challenge = { ...GAMES_TO_SCORE, score: score(9, 12, { enteredSide: 2, enteredById: JO.playerId }) };
/** Jo has a different one from Alex's. */
export const QUERIED: Challenge = { ...TO_CONFIRM, score: { ...TO_CONFIRM.score!, status: "Queried", answerBy: null } };
export const LEVEL: Challenge = { ...GAMES_TO_SCORE, score: score(8, 8, { status: "Approved" }) };
export const WON: Challenge = {
  ...TO_SCORE,
  score: score(6, 4, {
    status: "Approved",
    sets: [
      [6, 4],
      [3, 6],
      [10, 7],
    ].map(([first, second]) => ({ first, second, firstTiebreak: null, secondTiebreak: null })),
  }),
};
