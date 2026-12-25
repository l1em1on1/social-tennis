import type { components } from "@/lib/api/schema";

/**
 * The Socials' stories' world, as the mock API's fixed data has it: Thursday Club Night, open for anyone, on one
 * court this week, and Friday Mornings, for women at levels 2 to 4. Names and lists are as members see them, with no
 * Level, gender or Rating. Only the stories import it.
 */
type Schemas = components["schemas"];

/** A made-up id that's the same each time: `kind` keeps Players, courts and the rest apart. */
const id = (kind: string, n: number): string => `00000000-0000-4000-8000-000000${kind}${String(n).padStart(4, "0")}`;

export const CLUB_NIGHT_ID = id("51", 1);

/** Riverside's courts, as the mock API has them: court 6 is closed for a week while it's resurfaced. */
export const CLUB_COURTS: Schemas["ClubCourt"][] = [
  { id: id("c7", 1), number: 1, surface: "Acrylic", lights: true, closures: [] },
  { id: id("c7", 2), number: 2, surface: "Acrylic", lights: true, closures: [] },
  { id: id("c7", 3), number: 3, surface: "Astro", lights: true, closures: [] },
  { id: id("c7", 4), number: 4, surface: "Astro", lights: true, closures: [] },
  { id: id("c7", 5), number: 5, surface: "Astro", lights: false, closures: [] },
  {
    id: id("c7", 6),
    number: 6,
    surface: "Astro",
    lights: false,
    closures: [{ id: id("c8", 1), firstDay: "2026-12-14", lastDay: "2026-12-20" }],
  },
];

/** Courts a Social or a week picks, by their numbers, the top court first: none closed on the week. */
export const courtsOf = (...numbers: number[]): Schemas["SocialCourt"][] =>
  numbers
    .flatMap((n) => CLUB_COURTS.filter((court) => court.number === n))
    .map(({ id, number, surface, lights }) => ({ id, number, surface, lights, closure: null }));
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
    ? { id: id("60", n), playerId: null, name: player.guest, guest: true, happyToPlaySingles: false, socialRating: null, details: null }
    : {
        id: id("60", n),
        playerId: player.id,
        name: player.name,
        guest: false,
        happyToPlaySingles: singles,
        socialRating: null,
        details: null,
      };
}

/** One of the member's own Players, and what they've said to a week. */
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
    // Club Night's courts are 3 and 4, and this week plays on court 3 alone.
    courts: courtsOf(3),
    // A member is told of no other Social's courts.
    courtClashes: [],
    format: "FullRedraw",
    riverStart: null,
    singles: "Allowed",
    roundMinutes: 30,
    keepScores: false,
    note: "Just court 3 this week: the juniors have the rest.",
    status: "Open",
    changed: true,
    canManage: false,
    calledLately: false,
    list: CLUB_NIGHT_LIST,
    draw: null,
    yourPlayers: [yours(PLAYERS.alex, "In"), yours(PLAYERS.sam, "Maybe")],
    ...own,
  };
}

/** Friday Mornings' week opened early: two in, too few for a court, and a limit keeping Sam out. */
export const FRIDAY_WEEK = weekOf({
  socialId: FRIDAY_ID,
  socialName: "Friday Mornings",
  date: "2026-11-27",
  startTime: "10:00:00",
  endTime: "12:00:00",
  courts: courtsOf(1, 2),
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
 * A round's games, as places: each court of the draw, each side's places (one in singles, two in doubles), and the
 * games each side won, where the week keeps scores.
 */
type Games = { court: number; singles?: boolean; side1: number[]; side2: number[]; score?: [number, number] }[];

/**
 * A week's draw as the API answers it: `holders` are its places' names, place 1 first (null for an empty one), and
 * each round's games name places. Each round starts a round's length after the one before. With `canScore`, the
 * caller may put in every game's score. `courts` are the numbers of the courts the week plays on, the draw's court 1
 * first: a court of the draw past them has none now. Without them, a court's number is the draw's.
 */
export function drawOf(
  holders: (Schemas["SocialListEntry"] | null)[],
  rounds: Games[],
  own: Partial<Schemas["SocialSessionDraw"]> = {},
  {
    startTime = "19:00",
    roundMinutes = 30,
    canScore = false,
    courts,
  }: { startTime?: string; roundMinutes?: number; canScore?: boolean; courts?: number[] } = {},
): Schemas["SocialSessionDraw"] {
  /** Who holds the draw's place with this number; empty when nobody does. */
  const placeOf = (n: number): Schemas["SocialGamePlace"] => {
    const holder = holders[n - 1];
    return holder
      ? { place: n, entryId: holder.id, playerId: holder.playerId, name: holder.name, guest: holder.guest, empty: false }
      : { place: n, entryId: null, playerId: null, name: null, guest: false, empty: true };
  };
  const [hours, minutes] = startTime.split(":").map(Number);
  /** When a round starts, from the week's start and how long each round is. */
  const startOf = (round: number): string => {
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
        courtNumber: courts ? (courts[game.court - 1] ?? null) : game.court,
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
            courtNumber: game.courtNumber,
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
 * Club Night's open week, drawn: a full redraw on its one court, four rounds. Pat, a guest at Level 5, is the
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
  {},
  { courts: [3] },
);

/**
 * A week drawn for eight on two courts, before Sam went Maybe with nobody waiting: seven hold places, the eighth is
 * empty in every round, and the list's cut by the courts would leave three of the seven waiting.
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
  {},
  { courts: [3, 4] },
);

/**
 * A week drawn on its two courts, 3 and 6, four doubles and a singles court in turns among those who ticked it, then
 * court 6 dropped from it: out of date, the singles court with no court now, and Ella and Chris, on it, waiting by the list
 * now.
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
  { courts: [3] },
);

/** The out-of-date week's courts: court 3 alone, court 6 dropped since the draw was made. */
export const OUT_OF_DATE_COURTS = courtsOf(3);

/**
 * Club Night on its two courts: court 3, the top court, and court 4 for singles. Six in, and Nia, Ella and Chris
 * ticked singles, so court 4 is a singles court they take turns on.
 */
export const CLUB_NIGHT_COURTS_LIST: Schemas["SocialSessionList"] = {
  playing: [...OUT_OF_DATE_LIST.playing, ...OUT_OF_DATE_LIST.waiting],
  waiting: [],
  maybes: [],
  doublesCourts: 1,
  singlesCourts: 1,
};
export const CLUB_NIGHT_COURTS = courtsOf(3, 4);
export const CLUB_NIGHT_COURTS_DRAW = drawOf(
  CLUB_NIGHT_COURTS_LIST.playing,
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
  {},
  { courts: [3, 4] },
);

/** Friday Mornings under way: the river by level, round 1 only of six, the rest from the scores. */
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
 * Friday Mornings under way, its scores going in: round 1's is in, Alex and Sam won 6–4, and round 2 came from it,
 * the pairs split. Whoever sees it here may put in each score, and add a game.
 */
export const RIVER_SCORED_DRAW = drawOf(
  RIVER_LIST.playing,
  [[{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 4] }], [{ court: 1, side1: [1, 3], side2: [2, 4] }]],
  { format: "UpAndDownTheRiver", riverStart: "ByLevel", roundCount: 6, canAddGames: true },
  { startTime: "10:00", roundMinutes: 20, canScore: true },
);

/** Friday Mornings' last week, played, every score in: six rounds of the river on one court. */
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
 * Club Night under way with round 1's score in, then Pat, the guest, couldn't stay: Ella, first waiting, took Pat's
 * place in the rounds still to score, and round 1 keeps Pat, as it was played.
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
      places: keptFirst.places.map((place) => (place.place === 4 ? patPlayed : place)),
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

/** The Social a week is of, with a setting or more of its `own`. */
const socialOf = (week: Schemas["GetSocialSessionResponse"], own: Partial<Schemas["ClubSocial"]>): Schemas["ClubSocial"] => ({
  id: week.socialId,
  name: week.socialName,
  weekday: "Thursday",
  startTime: week.startTime,
  endTime: week.endTime,
  courts: courtsOf(3, 4),
  format: week.format,
  riverStart: week.riverStart,
  singles: week.singles,
  minLevel: null,
  maxLevel: null,
  gender: null,
  invitationOnly: false,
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
