import type { components } from "@/lib/api/schema";

/**
 * The Socials' stories' world (#15 PR 4b), as the mock API's fixed data has it: Thursday Club Night, open for anyone,
 * on one court this week, and Friday Mornings, for women at levels 2 to 4. Names and lists are as members see them,
 * with no Level, gender or Rating. Only the stories import it.
 */
type Schemas = components["schemas"];

const id = (kind: string, n: number) => `00000000-0000-4000-8000-000000${kind}${String(n).padStart(4, "0")}`;

export const CLUB_NIGHT_ID = id("51", 1);
export const FRIDAY_ID = id("51", 2);

export const PLAYERS = {
  alex: { id: id("70", 1), name: "Alex Morgan" },
  sam: { id: id("70", 2), name: "Sam Morgan" },
  jo: { id: id("70", 3), name: "Jo Bennett" },
  nia: { id: id("70", 7), name: "Nia Brooks" },
  ella: { id: id("70", 8), name: "Ella Grant" },
  chris: { id: id("70", 4), name: "Chris Lee" },
} as const;

/** A name on a week's list, as a member sees it: no details. */
export function named(n: number, player: { id: string; name: string } | { guest: string }, singles = false): Schemas["SocialListEntry"] {
  return "guest" in player
    ? { id: id("60", n), playerId: null, name: player.guest, guest: true, happyToPlaySingles: false, details: null }
    : { id: id("60", n), playerId: player.id, name: player.name, guest: false, happyToPlaySingles: singles, details: null };
}

export function yours(
  player: { id: string; name: string },
  answer: Schemas["SocialAnswer"],
  extra: { singles?: boolean; keptOutBy?: Schemas["SocialLimit"] } = {},
): Schemas["SocialSessionPlayer"] {
  return {
    playerId: player.id,
    name: player.name,
    answer,
    happyToPlaySingles: extra.singles ?? false,
    keptOutBy: extra.keptOutBy ?? null,
    rounds: [],
  };
}

/** Club Night's open week: one court, so Jo, Nia, Alex and a guest play; Ella and Chris wait; Sam's a Maybe. */
export const CLUB_NIGHT_LIST: Schemas["SocialSessionList"] = {
  playing: [named(1, PLAYERS.jo), named(2, PLAYERS.nia, true), named(3, PLAYERS.alex), named(4, { guest: "Pat Visitor" })],
  waiting: [named(5, PLAYERS.ella, true), named(6, PLAYERS.chris, true)],
  maybes: [named(7, PLAYERS.sam)],
  doublesCourts: 1,
  singlesCourts: 0,
};

/** A week of a Social, as `GET …/sessions/{date}` answers a member. */
export function weekOf(own: Partial<Schemas["GetSocialSessionResponse"]> = {}): Schemas["GetSocialSessionResponse"] {
  return {
    socialId: CLUB_NIGHT_ID,
    socialName: "Thursday Club Night",
    clubId: id("c0", 1),
    date: "2026-11-26",
    startTime: "19:00:00",
    endTime: "21:00:00",
    courts: 1,
    // No names unless a story gives them (#120): its courts are "Court 1", "Court 2".
    courtNames: [],
    format: "FullRedraw",
    riverStart: null,
    singles: "Allowed",
    roundMinutes: 30,
    keepScores: false,
    note: "Just court 3 this week: the juniors have the rest.",
    status: "Open",
    changed: true,
    canManage: false,
    list: CLUB_NIGHT_LIST,
    draw: null,
    yourPlayers: [yours(PLAYERS.alex, "In"), yours(PLAYERS.sam, "Maybe")],
    ...own,
  };
}

/** Friday Mornings' week opened early: two in, too few for a court, and the limits keeping Jo and Sam out. */
export const FRIDAY_WEEK = weekOf({
  socialId: FRIDAY_ID,
  socialName: "Friday Mornings",
  date: "2026-11-27",
  startTime: "10:00:00",
  endTime: "12:00:00",
  courts: 2,
  format: "UpAndDownTheRiver",
  riverStart: "ByLevel",
  singles: "None",
  roundMinutes: 20,
  keepScores: true,
  note: null,
  changed: false,
  list: { playing: [], waiting: [named(15, PLAYERS.nia), named(16, PLAYERS.ella)], maybes: [], doublesCourts: 0, singlesCourts: 0 },
  yourPlayers: [yours(PLAYERS.alex, null), yours(PLAYERS.sam, null, { keptOutBy: "NoLevel" })],
});

/**
 * A round's games, as places: each court, its name if it has one (#120), each side's places (one in singles, two in
 * doubles), and the games each side won, where the week keeps scores (PR 7).
 */
type Games = { court: number; courtName?: string; singles?: boolean; side1: number[]; side2: number[]; score?: [number, number] }[];

/**
 * A week's draw as the API answers it (#16): `holders` are its places' names, place 1 first (null for an empty one),
 * and each round's games name places. Each round starts a round's length after the one before. With `canScore`, the
 * caller may put in every game's score (PR 7).
 */
export function drawOf(
  holders: (Schemas["SocialListEntry"] | null)[],
  rounds: Games[],
  own: Partial<Schemas["SocialSessionDraw"]> = {},
  { startTime = "19:00", roundMinutes = 30, canScore = false } = {},
): Schemas["SocialSessionDraw"] {
  const placeOf = (n: number): Schemas["SocialGamePlace"] => {
    const holder = holders[n - 1];
    return holder
      ? { place: n, entryId: holder.id, playerId: holder.playerId, name: holder.name, guest: holder.guest, empty: false }
      : { place: n, entryId: null, playerId: null, name: null, guest: false, empty: true };
  };
  const [hours, minutes] = startTime.split(":").map(Number);
  const startOf = (round: number) => {
    const at = hours * 60 + minutes + (round - 1) * roundMinutes;
    return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}:00`;
  };
  const doublesCourts = rounds[0].filter((game) => !game.singles).length;
  return {
    format: "FullRedraw",
    riverStart: null,
    roundCount: rounds.length,
    doublesCourts,
    singlesCourts: rounds[0].length - doublesCourts,
    madeAt: "2026-11-25T18:00:00Z",
    places: holders.map((_, index) => placeOf(index + 1)),
    rounds: rounds.map((games, index) => ({
      round: index + 1,
      startTime: startOf(index + 1),
      games: games.map((game) => ({
        id: id("90", (index + 1) * 100 + game.court),
        court: game.court,
        courtName: game.courtName ?? null,
        singles: game.singles ?? false,
        side1: game.side1.map(placeOf),
        side2: game.side2.map(placeOf),
        score: game.score ? { side1: game.score[0], side2: game.score[1], version: 1 } : null,
        canScore,
      })),
      scored: games.some((game) => game.score),
      places: games.some((game) => game.score) ? holders.map((_, place) => placeOf(place + 1)) : [],
      placesVersion: 1,
    })),
    outOfDate: false,
    nowIn: [],
    nowOut: [],
    canAddGames: false,
    placesVersion: 1,
    ...own,
  };
}

/** A Player's rounds in a draw, as the API gives them with the week (`yourPlayers[].rounds`). */
export function roundsIn(draw: Schemas["SocialSessionDraw"], playerId: string): Schemas["SocialPlayerRound"][] {
  return draw.rounds.flatMap((round) =>
    round.games.flatMap((game) =>
      [
        [game.side1, game.side2],
        [game.side2, game.side1],
      ].flatMap(([side, other], index) => {
        const own = side.find((place) => place.playerId === playerId);
        if (!own) return [];
        const partner = side.find((place) => place.place !== own.place) ?? null;
        return [
          {
            round: round.round,
            gameId: game.id,
            startTime: round.startTime,
            court: game.court,
            courtName: game.courtName,
            singles: game.singles,
            side: index + 1,
            partner,
            opponents: other,
            score: game.score,
            canScore: game.canScore,
          },
        ];
      }),
    ),
  );
}

const [JO, NIA, ALEX, PAT] = CLUB_NIGHT_LIST.playing;

/**
 * Club Night's open week, drawn (#16): a full redraw on its one court, four rounds. Pat, a guest with Rating 3, is the
 * strongest, so Pat and Alex play Jo and Nia, then Pat and Nia play Jo and Alex, in turn. Ella and Chris wait.
 */
export const CLUB_NIGHT_DRAW = drawOf(
  [JO, NIA, ALEX, PAT],
  [
    [{ court: 1, side1: [4, 3], side2: [1, 2] }],
    [{ court: 1, side1: [4, 2], side2: [1, 3] }],
    [{ court: 1, side1: [4, 3], side2: [1, 2] }],
    [{ court: 1, side1: [4, 2], side2: [1, 3] }],
  ],
);

/**
 * A week drawn for eight on two courts (#16), before Sam went Maybe with nobody waiting: seven hold places, the
 * eighth is empty in every round, and the list's cut by the courts would leave three of the seven waiting.
 */
export const EMPTY_PLACE_LIST: Schemas["SocialSessionList"] = {
  playing: [named(41, PLAYERS.jo), named(42, PLAYERS.nia), named(43, PLAYERS.alex), named(44, PLAYERS.chris)],
  waiting: [named(45, PLAYERS.ella, true), named(46, { guest: "Pat Visitor" }), named(47, { guest: "Robin Fairway" })],
  maybes: [named(48, PLAYERS.sam)],
  doublesCourts: 1,
  singlesCourts: 0,
};
export const EMPTY_PLACE_DRAW = drawOf(
  [...EMPTY_PLACE_LIST.playing, ...EMPTY_PLACE_LIST.waiting, null],
  [
    [
      { court: 1, side1: [6, 2], side2: [7, 1] },
      { court: 2, side1: [3, 8], side2: [4, 5] },
    ],
    [
      { court: 1, side1: [6, 4], side2: [1, 3] },
      { court: 2, side1: [7, 5], side2: [2, 8] },
    ],
  ],
);

/**
 * A week drawn on two courts, four doubles and a singles court in turns among those who ticked it, then cut to one
 * court (#16): out of date, with Ella and Chris, on the singles court, waiting by the list now.
 */
export const OUT_OF_DATE_LIST: Schemas["SocialSessionList"] = {
  playing: [named(51, PLAYERS.jo), named(52, PLAYERS.nia, true), named(53, PLAYERS.alex), named(54, { guest: "Pat Visitor" })],
  waiting: [named(55, PLAYERS.ella, true), named(56, PLAYERS.chris, true)],
  maybes: [],
  doublesCourts: 1,
  singlesCourts: 0,
};
export const OUT_OF_DATE_DRAW = drawOf(
  [...OUT_OF_DATE_LIST.playing, ...OUT_OF_DATE_LIST.waiting],
  [
    [
      { court: 1, side1: [4, 3], side2: [1, 2] },
      { court: 2, singles: true, side1: [5], side2: [6] },
    ],
    [
      { court: 1, side1: [4, 6], side2: [1, 3] },
      { court: 2, singles: true, side1: [2], side2: [5] },
    ],
  ],
  { outOfDate: true, nowOut: OUT_OF_DATE_LIST.waiting },
);

/**
 * Club Night on its two courts, which its managers named (#120): Astro 3, the top court, and Astro 4 for singles. Six
 * in, and Nia, Ella and Chris ticked singles, so Astro 4 is a singles court they take turns on.
 */
export const NAMED_COURTS_LIST: Schemas["SocialSessionList"] = {
  playing: [...OUT_OF_DATE_LIST.playing, ...OUT_OF_DATE_LIST.waiting],
  waiting: [],
  maybes: [],
  doublesCourts: 1,
  singlesCourts: 1,
};
export const NAMED_COURTS = ["Astro 3", "Astro 4"];
export const NAMED_COURTS_DRAW = drawOf(NAMED_COURTS_LIST.playing, [
  [
    { court: 1, courtName: "Astro 3", side1: [4, 3], side2: [1, 2] },
    { court: 2, courtName: "Astro 4", singles: true, side1: [5], side2: [6] },
  ],
  [
    { court: 1, courtName: "Astro 3", side1: [4, 6], side2: [1, 3] },
    { court: 2, courtName: "Astro 4", singles: true, side1: [2], side2: [5] },
  ],
]);

/** Friday Mornings under way: the river by level, round 1 only of six, the rest from the scores (#16). */
export const RIVER_LIST: Schemas["SocialSessionList"] = {
  playing: [named(11, PLAYERS.alex), named(12, PLAYERS.nia), named(13, PLAYERS.ella), named(14, PLAYERS.sam)],
  waiting: [],
  maybes: [],
  doublesCourts: 1,
  singlesCourts: 0,
};
export const RIVER_DRAW = drawOf(
  RIVER_LIST.playing,
  [[{ court: 1, side1: [1, 4], side2: [2, 3] }]],
  { format: "UpAndDownTheRiver", riverStart: "ByLevel", roundCount: 6 },
  { startTime: "10:00", roundMinutes: 20 },
);

/**
 * Friday Mornings under way, its scores going in (#16, PR 7): round 1's is in, Alex and Sam won 6–4, and round 2 came
 * from it, the pairs split. Whoever sees it here may put in each score, and add a game.
 */
export const RIVER_SCORED_DRAW = drawOf(
  RIVER_LIST.playing,
  [[{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 4] }], [{ court: 1, side1: [1, 3], side2: [2, 4] }]],
  { format: "UpAndDownTheRiver", riverStart: "ByLevel", roundCount: 6, canAddGames: true },
  { startTime: "10:00", roundMinutes: 20, canScore: true },
);

/** Friday Mornings' last week, played, every score in (#16, PR 7): six rounds of the river on one court. */
export const RIVER_PLAYED_DRAW = drawOf(
  RIVER_LIST.playing,
  [
    [{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 4] }],
    [{ court: 1, side1: [1, 3], side2: [2, 4], score: [3, 6] }],
    [{ court: 1, side1: [1, 2], side2: [3, 4], score: [6, 2] }],
    [{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 3] }],
    [{ court: 1, side1: [1, 3], side2: [2, 4], score: [5, 6] }],
    [{ court: 1, side1: [1, 2], side2: [3, 4], score: [6, 4] }],
  ],
  { format: "UpAndDownTheRiver", riverStart: "ByLevel", roundCount: 6 },
  { startTime: "10:00", roundMinutes: 20 },
);

/**
 * Club Night under way with round 1's score in (#16, PR 7), then Pat, the guest, couldn't stay: Ella, first waiting,
 * took Pat's place in the rounds still to score, and round 1 keeps Pat, as it was played.
 */
const ELLA = CLUB_NIGHT_LIST.waiting[0];
const keptNow = drawOf(
  [JO, NIA, ALEX, ELLA],
  [[{ court: 1, side1: [4, 3], side2: [1, 2], score: [6, 3] }], [{ court: 1, side1: [4, 2], side2: [1, 3] }]],
  {},
  { canScore: true },
);
const [keptFirst] = keptNow.rounds;
const [patPlayed] = CLUB_NIGHT_DRAW.rounds[0].games[0].side1;
export const KEPT_ROUND_DRAW: Schemas["SocialSessionDraw"] = {
  ...keptNow,
  // Round 1 as it was played: Pat, who has no place now, in place 4.
  rounds: [
    {
      ...keptFirst,
      games: [{ ...keptFirst.games[0], side1: CLUB_NIGHT_DRAW.rounds[0].games[0].side1 }],
      places: keptFirst.places.map((place) => (Number(place.place) === 4 ? patPlayed : place)),
    },
    keptNow.rounds[1],
  ],
};
export const KEPT_ROUND_LIST: Schemas["SocialSessionList"] = {
  playing: [JO, NIA, ALEX, ELLA],
  waiting: [CLUB_NIGHT_LIST.waiting[1]],
  maybes: [named(7, PLAYERS.sam)],
  doublesCourts: 1,
  singlesCourts: 0,
};

const socialOf = (week: Schemas["GetSocialSessionResponse"], own: Partial<Schemas["ClubSocial"]>): Schemas["ClubSocial"] => ({
  id: week.socialId,
  name: week.socialName,
  weekday: "Thursday",
  startTime: week.startTime,
  endTime: week.endTime,
  courts: 2,
  format: week.format,
  riverStart: week.riverStart,
  singles: week.singles,
  minLevel: null,
  maxLevel: null,
  gender: null,
  keepScores: week.keepScores,
  endedAt: null,
  nextSession: null,
  canManage: false,
  ...own,
});

export const CLUB_NIGHT = socialOf(weekOf(), {});
export const FRIDAY_MORNINGS = socialOf(FRIDAY_WEEK, { weekday: "Friday", minLevel: 2, maxLevel: 4, gender: "Female" });
export const SUMMER_EVENINGS = socialOf(weekOf(), {
  id: id("51", 3),
  name: "Summer Evenings",
  weekday: "Wednesday",
  startTime: "18:30:00",
  endTime: "20:30:00",
  endedAt: "2026-09-30T19:30:00Z",
});
