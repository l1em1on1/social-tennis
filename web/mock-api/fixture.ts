import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

/**
 * The mock API's whole world (ADR-0009): fixed data, read by the
 * Chromatic snapshots of the screens (e2e/screens.spec.ts and
 * e2e/manager-pages.spec.ts). Nothing writes to it, so a page looks the same
 * on every run. Behaviour is tested against the real API.
 *
 * Who signs in decides what they see: each persona below is an email, and
 * the mock answers as the real API would for that User. One more is with the
 * Socials, as it's made from their data: Nia Brooks, a Social manager and
 * nothing else (FIXTURE_SOCIAL_MANAGER).
 */
export const FIXTURE_MANAGER = "snapshot-manager@example.com";
export const FIXTURE_ADMIN = "snapshot-admin@example.com";
/** Alex Morgan, a member, with a child, Sam, on the same login. */
export const FIXTURE_MEMBER = "alex.morgan@example.com";
/** Jo Bennett, a member and a League manager of Riverside: runs Summer Ladder and Autumn Singles. */
export const FIXTURE_LEAGUE_MANAGER = "jo.bennett@example.com";
/** Priya Shah, asking to join Riverside. */
export const FIXTURE_WAITING = "priya.shah@example.com";
/** Signed in for the first time: no Player yet. */
export const FIXTURE_NEWCOMER = "nell.newcomer@example.com";
/** Olly Outside: a Player in no Club. */
export const FIXTURE_OUTSIDER = "olly.outside@example.com";
/** Alex Morgan's Players on a day the API can't be read: signing in works, their lists fail (handlers.ts). */
export const FIXTURE_UNANSWERED = "alex.unanswered@example.com";

/** The day where the Club is, for every answer that says (ADR-0016). */
export const FIXTURE_TODAY = "2026-11-20";

const id = (kind: string, n: number): string => `00000000-0000-4000-8000-f${kind}${String(n).padStart(10, "0")}`;
export const FIXTURE_MEMBER_PLAYER_ID = id("b", 1);
export const FIXTURE_CHILD_PLAYER_ID = id("b", 2);

/** Fixed, so the Admin page marks the fixture Admin's own row as theirs. */
export const FIXTURE_USER_IDS: Record<string, string> = {
  [FIXTURE_MANAGER]: id("a", 1),
  [FIXTURE_ADMIN]: id("a", 2),
  // The Users who hold the Players below.
  "tom.okafor@example.com": id("a", 3),
  "priya.shah@example.com": id("a", 4),
  "chris.lee@example.com": id("a", 5),
  "jo.bennett@example.com": id("a", 6),
  "alex.morgan@example.com": id("a", 7),
  "ella.grant@example.com": id("a", 8),
  "nia.brooks@example.com": id("a", 9),
  [FIXTURE_NEWCOMER]: id("a", 10),
  [FIXTURE_OUTSIDER]: id("a", 11),
};

export const RIVERSIDE = { id: id("c", 1), name: "Riverside Tennis Club" };
export const HILLSIDE = { id: id("c", 2), name: "Hillside Social Tennis" };
export const CLUBS = [RIVERSIDE, HILLSIDE];

/** Riverside's join link is on; Hillside's is off. */
export const FIXTURE_JOIN_CODE = "FixedJoinCodeForSnapsh";

export const FIXTURE_LEAGUE_ID = id("e", 1);
export const FIXTURE_DOUBLES_LEAGUE_ID = id("e", 2);
/** Autumn Singles: started, with a Division of 3 and someone left out; its one Stage, October, closed, so it has ended. */
export const FIXTURE_STARTED_LEAGUE_ID = id("e", 3);
/** Summer Ladder: two Divisions, its Stage under way, Games still to score. Jo runs it. */
export const FIXTURE_RUNNING_LEAGUE_ID = id("e", 4);
/** Spring Ladder: its Stage past its deadline, held up by a tie, with a Team waiting for a place. */
export const FIXTURE_HELD_UP_LEAGUE_ID = id("e", 5);
/** Summer Doubles: not started, with a Team and a Player without a partner. Alex can join it. */
export const FIXTURE_OPEN_DOUBLES_LEAGUE_ID = id("e", 6);

/** Thursday Foursomes: Jo, Nia, Ella and Alex in one Division of 4, two of its 3 Games played. */
export const FIXTURE_FOURSOMES_LEAGUE_ID = id("e", 7);

/** Autumn Singles' Games: Jo beat Alex on a tiebreak, Chris won when Jo stopped early, and Alex v Chris wasn't played. */
export const FIXTURE_GAME_IDS = { played: id("9", 1), retirement: id("9", 2), notPlayed: id("9", 3) } as const;
export const FIXTURE_RUNNING_GAME_IDS = {
  joElla: id("9", 4),
  joNia: id("9", 5),
  ellaNia: id("9", 6),
  chrisAlex: id("9", 7),
  chrisSam: id("9", 8),
  alexSam: id("9", 9),
} as const;

/** Thursday Foursomes' Games, by pairs: Jo & Nia v Ella & Alex, Jo & Ella v Nia & Alex, Jo & Alex v Nia & Ella. */
export const FIXTURE_FOURSOMES_GAME_IDS = { joNia: id("9", 20), joElla: id("9", 21), joAlex: id("9", 22) } as const;

/** Without the confirming, which no fixture League asks for: the ladder and the Match screen say it differently. */
type FixtureScore = Omit<Schemas["LadderGameScore"], "confirmation" | "askedSide">;
/** Their login's roles are the Club's to keep (`fixtureMembers`). */
type FixtureMember = Omit<Schemas["ClubMember"], "roles">;

const member = (n: number, name: string, email: string, rest: Partial<FixtureMember> = {}): FixtureMember => ({
  playerId: id("b", n),
  userId: FIXTURE_USER_IDS[email],
  name,
  email,
  signedIn: true,
  gender: null,
  level: null,
  // Worked out last night; none for someone who joined since.
  doublesRating: 1_500,
  singlesRating: 1_500,
  ...rest,
});

/**
 * The Rating a Player counts at where they have this Level, as the API counts it for a Club going by Level, as every
 * fixture Club does (`ClubRatings.InUse`): 1,500 for Level 3 or none, and 200 more each Level up.
 */
const levelStart = (level: number | null): number => 1_500 + 200 * ((level ?? 3) - 3);

const alex = member(1, "Alex Morgan", "alex.morgan@example.com", {
  gender: "Female",
  level: 3,
  doublesRating: 1_542,
  singlesRating: 1_488,
});
const sam = member(2, "Sam Morgan", "alex.morgan@example.com");
const jo = member(3, "Jo Bennett", "jo.bennett@example.com", { gender: "Male", level: 4, doublesRating: 1_736, singlesRating: 1_690 });
const chris = member(4, "Chris Lee", "chris.lee@example.com", { signedIn: false, level: 2, doublesRating: 1_300, singlesRating: 1_300 });
const priya = member(5, "Priya Shah", "priya.shah@example.com");
const tom = member(6, "Tom Okafor", "tom.okafor@example.com", { doublesRating: null, singlesRating: null });
// Asking to join Spring Doubles together.
const nia = member(7, "Nia Brooks", "nia.brooks@example.com", { gender: "Female", level: 3, doublesRating: 1_495, singlesRating: 1_495 });
const ella = member(8, "Ella Grant", "ella.grant@example.com", { gender: "Female", level: 2, doublesRating: 1_363, singlesRating: 1_363 });

/**
 * The Club's members, and Olly, who is in none. Each Club gives its own Level,
 * so a Player's is on their membership, in `fixtureMembers`.
 */
const PLAYERS: Record<string, { id: string; name: string; email: string; gender: Schemas["PlayerGender"] | null }> = Object.fromEntries(
  [
    ...[alex, sam, jo, chris, priya, tom, nia, ella].map((m) => ({
      id: m.playerId,
      name: m.name,
      email: m.email!,
      gender: m.gender ?? null,
    })),
    { id: id("b", 9), name: "Olly Outside", email: FIXTURE_OUTSIDER, gender: null },
  ].map((player) => [player.id, player]),
);

interface FixtureClubMembers {
  /** In the API's order: by name, with a login's Players together. */
  members: FixtureMember[];
  asking: FixtureMember[];
  invites: Schemas["ClubInviteSummary"][];
  roles: Schemas["ClubRoleSummary"][];
}

/**
 * Riverside has someone in every state; Hillside has no one, so its empty
 * states show.
 */
export const fixtureMembers: Record<string, FixtureClubMembers> = {
  [RIVERSIDE.id]: {
    members: [alex, sam, chris, ella, jo, nia],
    asking: [priya, tom],
    invites: [
      // Addresses with no Player yet: an invite is used up by the first one.
      { id: id("d", 1), email: "dana.price@example.com", invitedAt: "2026-11-10T12:00:00Z" },
      { id: id("d", 2), email: "morgan.ellis@example.com", invitedAt: "2026-11-16T10:30:00Z" },
    ],
    roles: [
      { userId: FIXTURE_USER_IDS[FIXTURE_MANAGER], email: FIXTURE_MANAGER, role: "Manager" },
      // Jo creates leagues, and runs Autumn Singles and Summer Ladder.
      { userId: FIXTURE_USER_IDS[jo.email!], email: jo.email!, role: "LeagueManager" },
      // The API's order is by role, then email: Jo again, a Social manager too, and Nia, only that.
      { userId: FIXTURE_USER_IDS[jo.email!], email: jo.email!, role: "SocialManager" },
      { userId: FIXTURE_USER_IDS[nia.email!], email: nia.email!, role: "SocialManager" },
    ],
  },
  [HILLSIDE.id]: {
    members: [],
    asking: [],
    invites: [],
    roles: [{ userId: FIXTURE_USER_IDS[FIXTURE_MANAGER], email: FIXTURE_MANAGER, role: "Manager" }],
  },
};

export const isFixturePlayer = (playerId: string): boolean => Object.hasOwn(PLAYERS, playerId);

export const fixturePlayersOf = (email: string): Schemas["PlayerSummary"][] => {
  const clubs = (playerId: string): Schemas["PlayerClub"][] =>
    CLUBS.flatMap((club) => {
      const { members, asking } = fixtureMembers[club.id];
      const among = (list: FixtureMember[], approved: boolean): Schemas["PlayerClub"][] =>
        list.filter((m) => m.playerId === playerId).map(({ level }) => ({ id: club.id, name: club.name, approved, level }));
      return [...among(members, true), ...among(asking, false)];
    });
  return Object.values(PLAYERS)
    .filter((player) => player.email === email)
    .map((player) => ({ id: player.id, name: player.name, gender: player.gender, clubs: clubs(player.id) }));
};

const winterSingles = {
  id: FIXTURE_LEAGUE_ID,
  name: "Winter Singles",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2027-01-04",
  endDate: "2027-03-28",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Automatic",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  divisionSize: 4,
  standingsMode: "Standard",
  // Every League allows substitutes unless its Manager says not.
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const springDoubles = {
  id: FIXTURE_DOUBLES_LEAGUE_ID,
  name: "Spring Doubles",
  type: "DoublesMix",
  structure: "Knockout",
  startDate: "2027-04-05",
  endDate: "2027-06-27",
  stageLength: { count: 2, unit: "Weeks" },
  stageRoll: null,
  scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
  divisionSize: null,
  standingsMode: null,
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const autumnSingles = {
  id: FIXTURE_STARTED_LEAGUE_ID,
  name: "Autumn Singles",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2026-10-01",
  endDate: "2026-10-31",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Manual",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
  divisionSize: 4,
  standingsMode: "Standard",
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const summerLadder = {
  id: FIXTURE_RUNNING_LEAGUE_ID,
  name: "Summer Ladder",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2026-10-01",
  endDate: "2027-03-31",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Automatic",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
  divisionSize: 3,
  // Ranked by points: see its standings.
  standingsMode: "BonusPoints",
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const springLadder = {
  id: FIXTURE_HELD_UP_LEAGUE_ID,
  name: "Spring Ladder",
  type: "SinglesMixed",
  structure: "Divisional",
  startDate: "2026-10-01",
  endDate: "2027-01-31",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Manual",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
  divisionSize: 2,
  standingsMode: "Standard",
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const summerDoubles = {
  id: FIXTURE_OPEN_DOUBLES_LEAGUE_ID,
  name: "Summer Doubles",
  type: "DoublesMix",
  structure: "Divisional",
  startDate: "2027-05-03",
  endDate: "2027-08-29",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Automatic",
  scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
  divisionSize: 4,
  standingsMode: "Standard",
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const thursdayFoursomes = {
  id: FIXTURE_FOURSOMES_LEAGUE_ID,
  name: "Thursday Foursomes",
  type: "Foursomes",
  structure: "Divisional",
  startDate: "2026-11-01",
  endDate: "2027-02-28",
  stageLength: { count: 1, unit: "Months" },
  stageRoll: "Manual",
  scoreFormat: { gamesPerSet: 9, setsPerGame: 1, matchTiebreakDecider: false },
  divisionSize: null,
  standingsMode: null,
  substitutesAllowed: true,
  confirmScores: false,
} as const;

const autumnStage = { number: 1, startDate: "2026-10-01", endDate: "2026-10-31" };
const foursomesStage = { number: 1, startDate: "2026-11-01", endDate: "2026-11-30" };
const summerStage = { number: 2, startDate: "2026-11-01", endDate: "2026-11-30" };
const springStage = { number: 1, startDate: "2026-10-01", endDate: "2026-10-31" };

const inLeague = (who: FixtureMember, joinedAt: string, teamId: string | null): Schemas["LeagueParticipantSummary"] => ({
  playerId: who.playerId,
  name: who.name,
  email: who.email,
  rating: levelStart(who.level),
  joinedAt,
  gender: who.gender,
  teamId,
});

/** Its Rating is the average of its Players', as the API works it out. */
const team = (
  n: number,
  members: FixtureMember[],
  position: number | null = null,
  division: number | null = null,
): Schemas["LeagueTeamSummary"] => ({
  id: id("f", n),
  playerIds: members.map((m) => m.playerId),
  rating: members.reduce((sum, m) => sum + levelStart(m.level), 0) / members.length,
  position,
  division,
  withdrawn: false,
});

const asked = (
  who: FixtureMember,
  status: Schemas["LeagueJoinRequestStatus"],
  requestedAt: string,
  decidedAt: string | null,
  partner?: FixtureMember,
): Schemas["LeagueJoinRequestSummary"] => ({
  playerId: who.playerId,
  name: who.name,
  email: who.email,
  rating: levelStart(who.level),
  gender: who.gender,
  partner: partner
    ? { playerId: partner.playerId, name: partner.name, email: partner.email, rating: levelStart(partner.level), gender: partner.gender }
    : null,
  status,
  requestedAt,
  decidedAt,
});

export const TIME_ZONE = "Europe/London";

const club = { clubId: RIVERSIDE.id, clubName: RIVERSIDE.name, timeZone: TIME_ZONE };

/**
 * As its Club's managers see it. Who runs it (`managers`) is listed with
 * emails; the mock blanks them for anyone else.
 */
export const fixtureLeaguePages: Record<string, Schemas["GetLeagueResponse"]> = {
  /**
   * Winter Singles: one request waiting, two in, and the Club's other members still to add.
   * Jo's request was turned down and the Manager then added him, which the page
   * allows: it keeps him under Rejected. Requests in the API's order: waiting
   * first, then the latest decided.
   */
  [winterSingles.id]: {
    ...winterSingles,
    ...club,
    participants: [inLeague(alex, "2026-11-02T20:10:00Z", id("f", 1)), inLeague(jo, "2026-11-05T19:20:00Z", id("f", 2))],
    joinRequests: [
      asked(sam, "Pending", "2026-11-14T17:45:00Z", null),
      asked(jo, "Rejected", "2026-11-04T09:00:00Z", "2026-11-05T08:00:00Z"),
      asked(alex, "Approved", "2026-11-02T20:10:00Z", "2026-11-03T10:00:00Z"),
    ],
    teams: [team(1, [alex]), team(2, [jo])],
    stage: null,
    managers: [],
    runsClub: true,
    withdrawalRequests: [],
  },
  /**
   * Spring Doubles (mixed): Alex and Jo are a Team, and Sam and Chris, added by
   * the Manager, are still without a partner. Nia asked to join with Ella:
   * both are women, so the page warns but lets the Manager approve.
   */
  [springDoubles.id]: {
    ...springDoubles,
    ...club,
    participants: [
      inLeague(alex, "2026-11-06T10:00:00Z", id("f", 3)),
      inLeague(jo, "2026-11-06T10:05:00Z", id("f", 3)),
      inLeague(sam, "2026-11-07T18:00:00Z", null),
      inLeague(chris, "2026-11-08T09:30:00Z", null),
    ],
    joinRequests: [asked(nia, "Pending", "2026-11-15T19:00:00Z", null, ella)],
    teams: [team(3, [alex, jo])],
    stage: null,
    managers: [],
    runsClub: true,
    withdrawalRequests: [],
  },
  /**
   * Autumn Singles, started: Jo, Alex and Chris are Division 1, each
   * playing the other two, and the Manager left Sam out, so he is in
   * the League without a place.
   */
  [autumnSingles.id]: {
    ...autumnSingles,
    ...club,
    participants: [
      inLeague(alex, "2026-09-10T18:00:00Z", id("f", 5)),
      inLeague(jo, "2026-09-11T09:30:00Z", id("f", 4)),
      inLeague(chris, "2026-09-12T12:00:00Z", id("f", 6)),
      inLeague(sam, "2026-09-20T20:15:00Z", id("f", 7)),
    ],
    joinRequests: [],
    teams: [team(5, [alex], 2, 1), team(4, [jo], 1, 1), team(6, [chris], 3, 1), team(7, [sam])],
    stage: autumnStage,
    managers: [{ userId: FIXTURE_USER_IDS[jo.email!], name: jo.name, email: jo.email }],
    runsClub: true,
    withdrawalRequests: [],
  },
  /** Summer Ladder: Jo, Nia and Ella in Division 1; Chris, Sam and Alex in Division 2. Jo runs it. */
  [summerLadder.id]: {
    ...summerLadder,
    ...club,
    participants: [
      inLeague(jo, "2026-09-02T18:00:00Z", id("f", 10)),
      inLeague(ella, "2026-09-03T18:00:00Z", id("f", 11)),
      inLeague(nia, "2026-09-04T18:00:00Z", id("f", 12)),
      inLeague(chris, "2026-09-05T18:00:00Z", id("f", 13)),
      inLeague(alex, "2026-09-06T18:00:00Z", id("f", 14)),
      inLeague(sam, "2026-09-07T18:00:00Z", id("f", 15)),
    ],
    joinRequests: [],
    teams: [
      team(10, [jo], 1, 1),
      team(12, [nia], 2, 1),
      team(11, [ella], 3, 1),
      team(13, [chris], 4, 2),
      team(15, [sam], 5, 2),
      team(14, [alex], 6, 2),
    ],
    stage: summerStage,
    managers: [{ userId: FIXTURE_USER_IDS[jo.email!], name: jo.name, email: jo.email }],
    runsClub: true,
    withdrawalRequests: [],
  },
  /** Spring Ladder: Jo and Chris in Division 1, Ella and Nia in Division 2, and Sam waiting for a place. */
  [springLadder.id]: {
    ...springLadder,
    ...club,
    participants: [
      inLeague(jo, "2026-09-02T18:00:00Z", id("f", 20)),
      inLeague(chris, "2026-09-05T18:00:00Z", id("f", 21)),
      inLeague(ella, "2026-09-03T18:00:00Z", id("f", 22)),
      inLeague(nia, "2026-09-04T18:00:00Z", id("f", 23)),
      inLeague(sam, "2026-10-12T19:00:00Z", id("f", 24)),
    ],
    joinRequests: [],
    teams: [team(20, [jo], 1, 1), team(21, [chris], 2, 1), team(22, [ella], 3, 2), team(23, [nia], 4, 2), team(24, [sam])],
    stage: springStage,
    managers: [],
    runsClub: true,
    withdrawalRequests: [],
  },
  /** Thursday Foursomes: Jo, Nia, Ella and Alex, each a Team of one, in one Division. */
  [thursdayFoursomes.id]: {
    ...thursdayFoursomes,
    ...club,
    participants: [
      inLeague(jo, "2026-10-20T18:00:00Z", id("f", 40)),
      inLeague(nia, "2026-10-21T18:00:00Z", id("f", 41)),
      inLeague(ella, "2026-10-22T18:00:00Z", id("f", 42)),
      inLeague(alex, "2026-10-23T18:00:00Z", id("f", 43)),
    ],
    joinRequests: [],
    teams: [team(40, [jo], 1, 1), team(41, [nia], 2, 1), team(42, [ella], 3, 1), team(43, [alex], 4, 1)],
    stage: foursomesStage,
    managers: [],
    runsClub: true,
    withdrawalRequests: [],
  },
  /** Summer Doubles: Jo and Nia are a Team, and Ella waits for a partner. */
  [summerDoubles.id]: {
    ...summerDoubles,
    ...club,
    participants: [
      inLeague(jo, "2026-11-10T19:00:00Z", id("f", 30)),
      inLeague(nia, "2026-11-10T19:05:00Z", id("f", 30)),
      inLeague(ella, "2026-11-11T08:30:00Z", null),
    ],
    joinRequests: [],
    teams: [team(30, [jo, nia])],
    stage: null,
    managers: [],
    runsClub: true,
    withdrawalRequests: [],
  },
};

/** As the API lists them. */
export const LEAGUES_BY_START = Object.values(fixtureLeaguePages).sort(
  (a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name),
);

/** Besides its Club's managers: by email. */
export const LEAGUE_RUNNERS: Record<string, string[]> = {
  [autumnSingles.id]: [jo.email!],
  [summerLadder.id]: [jo.email!],
};

const score = (winner: 1 | 2, first: number, second: number, extra: Partial<Schemas["SetScore"]> = {}): FixtureScore => ({
  winner,
  retired: false,
  sets: [{ first, second, firstTiebreak: null, secondTiebreak: null, matchTiebreak: false, ...extra }],
});

const autumnScores = {
  played: score(1, 6, 5, { firstTiebreak: 7, secondTiebreak: 4 }),
  retirement: { ...score(2, 2, 4), retired: true },
} satisfies Record<string, FixtureScore>;

/** Jo v Alex as Alex first entered it, the tiebreak points the wrong way round. */
const alexFirst = score(2, 5, 6, { firstTiebreak: 4, secondTiebreak: 7 });

const competitor = (n: number, position: number, who: FixtureMember): Schemas["LadderCompetitor"] => ({
  teamId: id("f", n),
  position,
  players: [{ playerId: who.playerId, name: who.name }],
  withdrawn: false,
});

const standing = (
  n: number,
  rank: number,
  [played, won, lost, gamesFor, gamesAgainst]: number[],
  move: Schemas["StandingMove"] | null,
  tied = false,
  points?: number,
): Schemas["LadderStanding"] => ({ teamId: id("f", n), rank, played, won, lost, gamesFor, gamesAgainst, tied, move, points });

const G = FIXTURE_RUNNING_GAME_IDS;
const F = FIXTURE_FOURSOMES_GAME_IDS;

/**
 * As its Club's managers see it; the mock sets `yourPlayerIds` and `canManage`
 * per User.
 */
export const fixtureLadders: Record<string, Schemas["GetLeagueLadderResponse"]> = {
  [autumnSingles.id]: {
    id: autumnSingles.id,
    name: autumnSingles.name,
    clubName: RIVERSIDE.name,
    type: autumnSingles.type,
    stage: autumnStage,
    yourPlayerIds: [],
    // October, its one Stage, is closed (see its Games): the League has ended.
    heldUp: false,
    awaiting: { unscoredGameIds: [], ties: [], partnersLeaving: [], queriedGameIds: [] },
    ended: true,
    managers: [{ name: jo.name }],
    canManage: true,
    divisions: [
      {
        number: 1,
        playersTies: [],
        competitors: [competitor(4, 1, jo), competitor(5, 2, alex), competitor(6, 3, chris)],
        // Every pair once, the higher place first.
        games: [
          { id: FIXTURE_GAME_IDS.played, firstTeamId: id("f", 4), secondTeamId: id("f", 5), score: autumnScores.played, notPlayed: false },
          {
            id: FIXTURE_GAME_IDS.retirement,
            firstTeamId: id("f", 4),
            secondTeamId: id("f", 6),
            score: autumnScores.retirement,
            notPlayed: false,
          },
          // Not played: Alex and Chris never found a date.
          { id: FIXTURE_GAME_IDS.notPlayed, firstTeamId: id("f", 5), secondTeamId: id("f", 6), score: null, notPlayed: true },
        ],
        // Chris 4–2 and Jo 8–9 both won once, so games difference puts Chris first.
        standings: [
          standing(6, 1, [1, 1, 0, 4, 2], "Stays"),
          standing(4, 2, [2, 1, 1, 8, 9], "Stays"),
          standing(5, 3, [1, 0, 1, 5, 6], "Stays"),
        ],
      },
    ],
  },
  [summerLadder.id]: {
    id: summerLadder.id,
    name: summerLadder.name,
    clubName: RIVERSIDE.name,
    type: summerLadder.type,
    stage: summerStage,
    yourPlayerIds: [],
    heldUp: false,
    awaiting: { unscoredGameIds: [G.ellaNia, G.chrisAlex], ties: [], partnersLeaving: [], queriedGameIds: [] },
    ended: false,
    managers: [{ name: jo.name }],
    canManage: true,
    divisions: [
      {
        number: 1,
        playersTies: [],
        competitors: [competitor(10, 1, jo), competitor(12, 2, nia), competitor(11, 3, ella)],
        games: [
          { id: G.joElla, firstTeamId: id("f", 10), secondTeamId: id("f", 11), score: score(1, 6, 3), notPlayed: false },
          { id: G.joNia, firstTeamId: id("f", 10), secondTeamId: id("f", 12), score: score(1, 6, 4), notPlayed: false },
          { id: G.ellaNia, firstTeamId: id("f", 12), secondTeamId: id("f", 11), score: null, notPlayed: false },
        ],
        // Bonus points: Jo 2 won + 2 played + 1 for playing both; Nia and Ella 1 each, games difference between them.
        standings: [
          standing(10, 1, [2, 2, 0, 12, 7], "Stays", false, 5),
          standing(12, 2, [1, 0, 1, 4, 6], "Stays", false, 1),
          standing(11, 3, [1, 0, 1, 3, 6], "Down", false, 1),
        ],
      },
      {
        number: 2,
        playersTies: [],
        competitors: [competitor(13, 4, chris), competitor(15, 5, sam), competitor(14, 6, alex)],
        games: [
          { id: G.chrisSam, firstTeamId: id("f", 13), secondTeamId: id("f", 15), score: score(1, 6, 2), notPlayed: false },
          // Arranged: Chris set it for yesterday, and nobody has entered the score yet.
          {
            id: G.chrisAlex,
            firstTeamId: id("f", 13),
            secondTeamId: id("f", 14),
            score: null,
            notPlayed: false,
            date: "2026-11-19",
            startTime: "18:30:00",
            court: "6 - astro",
          },
          { id: G.alexSam, firstTeamId: id("f", 15), secondTeamId: id("f", 14), score: score(1, 6, 4), notPlayed: false },
        ],
        // Sam and Chris won once each, but Sam has played both Games: 1 + 2 + 1 beats Chris's 1 + 1.
        standings: [
          standing(15, 1, [2, 1, 1, 8, 10], "Up", false, 4),
          standing(13, 2, [1, 1, 0, 6, 2], "Stays", false, 2),
          standing(14, 3, [1, 0, 1, 4, 6], "Stays", false, 1),
        ],
      },
    ],
  },
  [springLadder.id]: {
    id: springLadder.id,
    name: springLadder.name,
    clubName: RIVERSIDE.name,
    type: springLadder.type,
    stage: springStage,
    yourPlayerIds: [],
    // October's deadline has passed, and Ella and Nia never played: who goes up is the Manager's to decide.
    heldUp: true,
    awaiting: {
      unscoredGameIds: [],
      ties: [{ division: 2, teamIds: [id("f", 22), id("f", 23)] }],
      partnersLeaving: [],
      queriedGameIds: [],
    },
    ended: false,
    managers: [],
    canManage: true,
    divisions: [
      {
        number: 1,
        playersTies: [],
        competitors: [competitor(20, 1, jo), competitor(21, 2, chris)],
        games: [{ id: id("9", 10), firstTeamId: id("f", 20), secondTeamId: id("f", 21), score: score(1, 6, 4), notPlayed: false }],
        standings: [standing(20, 1, [1, 1, 0, 6, 4], "Stays"), standing(21, 2, [1, 0, 1, 4, 6], "Down")],
      },
      {
        number: 2,
        playersTies: [],
        competitors: [competitor(22, 3, ella), competitor(23, 4, nia)],
        games: [{ id: id("9", 11), firstTeamId: id("f", 22), secondTeamId: id("f", 23), score: null, notPlayed: true }],
        standings: [standing(22, 1, [0, 0, 0, 0, 0], null, true), standing(23, 1, [0, 0, 0, 0, 0], null, true)],
      },
    ],
  },
  /**
   * 3 Games of rotating pairs, ranked by games banked; one Division, so nobody
   * moves.
   */
  [thursdayFoursomes.id]: {
    id: thursdayFoursomes.id,
    name: thursdayFoursomes.name,
    clubName: RIVERSIDE.name,
    type: thursdayFoursomes.type,
    stage: foursomesStage,
    yourPlayerIds: [],
    heldUp: false,
    awaiting: { unscoredGameIds: [F.joAlex], ties: [], partnersLeaving: [], queriedGameIds: [] },
    ended: false,
    managers: [],
    canManage: true,
    divisions: [
      {
        number: 1,
        playersTies: [],
        competitors: [competitor(40, 1, jo), competitor(41, 2, nia), competitor(42, 3, ella), competitor(43, 4, alex)],
        games: [
          {
            id: F.joNia,
            firstTeamId: id("f", 40),
            firstPartnerTeamId: id("f", 41),
            secondTeamId: id("f", 42),
            secondPartnerTeamId: id("f", 43),
            score: score(1, 9, 6),
            notPlayed: false,
          },
          {
            id: F.joElla,
            firstTeamId: id("f", 40),
            firstPartnerTeamId: id("f", 42),
            secondTeamId: id("f", 41),
            secondPartnerTeamId: id("f", 43),
            score: score(2, 5, 9),
            notPlayed: false,
          },
          {
            id: F.joAlex,
            firstTeamId: id("f", 40),
            firstPartnerTeamId: id("f", 43),
            secondTeamId: id("f", 41),
            secondPartnerTeamId: id("f", 42),
            score: null,
            notPlayed: false,
          },
        ],
        // Games banked: Nia 9 + 9 = 18, Alex 6 + 9 = 15, Jo 9 + 5 = 14, Ella 6 + 5 = 11.
        standings: [
          standing(41, 1, [2, 2, 0, 18, 11], "Stays"),
          standing(43, 2, [2, 1, 1, 15, 14], "Stays"),
          standing(40, 3, [2, 1, 1, 14, 15], "Stays"),
          standing(42, 4, [2, 0, 2, 11, 18], "Stays"),
        ],
      },
    ],
  },
};

/**
 * Closing a Stage: Spring Ladder's Stage 1, with the tie to order, Sam waiting, and November as Stage 2; and Summer
 * Ladder's Stage 2, with Games still to score; and Thursday Foursomes' Stage 1, with Jo and Alex's Game to score.
 */
export const fixtureCloses: Record<string, Schemas["GetStageCloseResponse"]> = {
  [springLadder.id]: {
    stage: springStage,
    leagueEndDate: springLadder.endDate,
    heldUp: true,
    divisions: fixtureLadders[springLadder.id].divisions,
    awaiting: fixtureLadders[springLadder.id].awaiting,
    waiting: [{ teamId: id("f", 24), players: [{ playerId: sam.playerId, name: sam.name }] }],
    nextStage: { startDate: "2026-11-01", endDate: "2026-11-30" },
    replaceable: [],
  },
  [summerLadder.id]: {
    stage: summerStage,
    leagueEndDate: summerLadder.endDate,
    heldUp: false,
    divisions: fixtureLadders[summerLadder.id].divisions,
    awaiting: fixtureLadders[summerLadder.id].awaiting,
    waiting: [],
    nextStage: { startDate: "2026-12-01", endDate: "2026-12-31" },
    replaceable: [],
  },
  [thursdayFoursomes.id]: {
    stage: foursomesStage,
    leagueEndDate: thursdayFoursomes.endDate,
    heldUp: fixtureLadders[thursdayFoursomes.id].heldUp,
    divisions: fixtureLadders[thursdayFoursomes.id].divisions,
    awaiting: fixtureLadders[thursdayFoursomes.id].awaiting,
    waiting: [],
    nextStage: { startDate: "2026-12-01", endDate: "2026-12-31" },
    replaceable: [],
  },
};

/** Starting a League: Winter Singles, Alex and Jo, by join time, as their Ratings are the same; Sam's request is still waiting. */
export const fixtureLeagueStarts: Record<string, Schemas["GetLeagueStartResponse"]> = {
  [winterSingles.id]: {
    competitors: [
      { teamId: id("f", 1), players: [{ playerId: alex.playerId, name: alex.name }], rating: 1_500, joinedAt: "2026-11-02T20:10:00Z" },
      { teamId: id("f", 2), players: [{ playerId: jo.playerId, name: jo.name }], rating: 1_500, joinedAt: "2026-11-05T19:20:00Z" },
    ],
    divisionSize: 4,
    divisions: [2],
    unpaired: [],
    waitingRequestCount: 1,
    firstStage: { number: 1, startDate: "2027-01-04", endDate: "2027-02-03" },
  },
  // Summer Doubles: Jo and Nia's Team alone, with Ella still to pair, so not enough Teams for a ladder yet.
  [summerDoubles.id]: {
    competitors: [
      {
        teamId: id("f", 30),
        players: [
          { playerId: jo.playerId, name: jo.name },
          { playerId: nia.playerId, name: nia.name },
        ],
        rating: 1_500,
        joinedAt: "2026-11-10T19:00:00Z",
      },
    ],
    divisionSize: 4,
    divisions: [],
    unpaired: [{ playerId: ella.playerId, name: ella.name }],
    waitingRequestCount: 0,
    firstStage: { number: 1, startDate: "2027-05-03", endDate: "2027-06-02" },
  },
};

const user = (
  email: string,
  players: { id: string; name: string }[],
  roles: Partial<Schemas["UserSummary"]> = {},
): Schemas["UserSummary"] => ({
  id: FIXTURE_USER_IDS[email],
  email,
  clubs: [],
  admin: false,
  adminBySetting: false,
  lastAdmin: false,
  signedIn: true,
  players,
  ...roles,
});

const holds = (email: string): Schemas["UserPlayer"][] =>
  Object.values(PLAYERS)
    .filter((player) => player.email === email)
    .map(({ id, name }) => ({ id, name }));

/**
 * As the API lists them: not signed in yet, then managers and Admins, then members, each by name. Chris Lee's User was
 * made when a Manager added him.
 */
export const fixtureUsers: Schemas["UserSummary"][] = [
  user(chris.email!, holds(chris.email!), { signedIn: false }),
  user(FIXTURE_ADMIN, [], { admin: true, adminBySetting: true }),
  user(FIXTURE_MANAGER, [], { clubs: CLUBS.map(({ id, name }) => ({ clubId: id, clubName: name, role: "Manager" as const })) }),
  user(alex.email!, holds(alex.email!)),
  user(ella.email!, holds(ella.email!)),
  user(jo.email!, holds(jo.email!), {
    clubs: [
      { clubId: RIVERSIDE.id, clubName: RIVERSIDE.name, role: "LeagueManager" },
      { clubId: RIVERSIDE.id, clubName: RIVERSIDE.name, role: "SocialManager" },
    ],
  }),
  user(FIXTURE_NEWCOMER, []),
  user(nia.email!, holds(nia.email!), { clubs: [{ clubId: RIVERSIDE.id, clubName: RIVERSIDE.name, role: "SocialManager" }] }),
  user(FIXTURE_OUTSIDER, holds(FIXTURE_OUTSIDER)),
  user(priya.email!, holds(priya.email!)),
  user(tom.email!, holds(tom.email!)),
];

const snapshot = (gameScore: FixtureScore, playedOn: string): Schemas["ScoreSnapshot"] => ({ ...gameScore, playedOn });

export interface FixtureSubstitute {
  side: number;
  replaced: { playerId: string; name: string };
  substitute: { playerId: string; name: string };
}

/**
 * Subs: Alex stands in for Nia against Ella, in Summer Ladder's Division 1, where Alex doesn't play. A Game
 * nobody has scored, so Alex can enter its score, and Jo, who runs the League, can take Alex out.
 */
export const fixtureSubstitutes: Record<string, FixtureSubstitute[]> = {
  [G.ellaNia]: [
    { side: 1, replaced: { playerId: nia.playerId, name: nia.name }, substitute: { playerId: alex.playerId, name: alex.name } },
  ],
};

export const fixtureDateSetBy: Record<string, string> = { [G.chrisAlex]: chris.name };

/**
 * The days that suit everyone in a Game, as its own Players see them,
 * by Game id: Chris and Alex share an evening and a whole day, and Ella hasn't said when she's free.
 */
export const fixtureGameAvailability: Record<string, Schemas["GameAvailability"]> = {
  [G.chrisAlex]: {
    shared: [
      { date: "2026-11-24", from: "18:30:00", to: "22:00:00" },
      { date: "2026-11-27", from: null, to: null },
    ],
    notGiven: [],
  },
  [G.ellaNia]: { shared: [], notGiven: [ella.name] },
};

export const fixtureDefaultTimes: Record<string, Schemas["WeekdayTimes"][]> = {
  [alex.playerId]: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((weekday) => ({
    weekday: weekday as Schemas["Weekday"],
    from: "18:00:00",
    to: "22:00:00",
  })),
};

/**
 * The days each Player picked in a League's current Stage, by League and Player, as the API gives them:
 * Alex's in Summer Ladder's November Stage. Tuesday 24 at the weekday default, Thursday 26 in a morning of its own,
 * Friday 27 any time, and Saturday 28 at the weekend default.
 */
export const fixtureStageDays: Record<string, Record<string, Schemas["AvailabilityDay"][]>> = {
  [summerLadder.id]: {
    [alex.playerId]: [
      { date: "2026-11-24", times: "Default", from: "18:00:00", to: "22:00:00" },
      { date: "2026-11-26", times: "Window", from: "10:00:00", to: "12:00:00" },
      { date: "2026-11-27", times: "AnyTime", from: null, to: null },
      { date: "2026-11-28", times: "Default", from: null, to: null },
    ],
  },
};

export const fixtureGameScores: Record<string, Pick<Schemas["GetGameResponse"], "score" | "history">> = {
  // Alex entered it as Alex's win; Jo corrected the tiebreak the next morning.
  [FIXTURE_GAME_IDS.played]: {
    score: {
      ...autumnScores.played,
      playedOn: "2026-10-08",
      submittedBy: alex.name,
      recordedByManager: false,
      submittedAt: "2026-10-08T19:40:00Z",
      version: 812,
    },
    history: [
      {
        kind: "Corrected",
        by: jo.name,
        at: "2026-10-09T07:15:00Z",
        before: snapshot(alexFirst, "2026-10-08"),
        after: snapshot(autumnScores.played, "2026-10-08"),
      },
      { kind: "Entered", by: alex.name, at: "2026-10-08T19:40:00Z", before: null, after: snapshot(alexFirst, "2026-10-08") },
    ],
  },
  [FIXTURE_GAME_IDS.retirement]: {
    score: {
      ...autumnScores.retirement,
      playedOn: "2026-10-12",
      submittedBy: jo.name,
      recordedByManager: false,
      submittedAt: "2026-10-12T18:05:00Z",
      version: 640,
    },
    history: [
      { kind: "Entered", by: jo.name, at: "2026-10-12T18:05:00Z", before: null, after: snapshot(autumnScores.retirement, "2026-10-12") },
    ],
  },
  [G.joElla]: entered(score(1, 6, 3), "2026-11-04", jo.name, "2026-11-04T20:10:00Z"),
  [G.joNia]: entered(score(1, 6, 4), "2026-11-09", nia.name, "2026-11-09T21:00:00Z"),
  [G.chrisSam]: entered(score(1, 6, 2), "2026-11-06", chris.name, "2026-11-06T18:30:00Z"),
  [G.alexSam]: entered(score(1, 6, 4), "2026-11-15", sam.name, "2026-11-15T12:20:00Z"),
  [id("9", 10)]: entered(score(1, 6, 4), "2026-10-20", jo.name, "2026-10-20T19:00:00Z"),
  [F.joNia]: entered(score(1, 9, 6), "2026-11-05", ella.name, "2026-11-05T21:30:00Z"),
  [F.joElla]: entered(score(2, 5, 9), "2026-11-12", alex.name, "2026-11-12T21:15:00Z"),
};

function entered(gameScore: FixtureScore, playedOn: string, by: string, at: string): Pick<Schemas["GetGameResponse"], "score" | "history"> {
  return {
    score: { ...gameScore, playedOn, submittedBy: by, recordedByManager: false, submittedAt: at, version: 100 },
    history: [{ kind: "Entered", by, at, before: null, after: snapshot(gameScore, playedOn) }],
  };
}

/** Whether a League's current Stage has closed: Autumn's October, its last, has; the others' haven't. A latest Stage closes only as the League's last. */
export const STAGE_CLOSED: Record<string, boolean> = { [autumnSingles.id]: true };

/* Riverside's Socials, with weeks in every state and a list with each kind of
   name. Friday Mornings keeps Jo out by gender, and Sam by having no level. */

/** Thursday Club Night: an open week whose list has every kind of name, a cancelled week, and past weeks. */
export const FIXTURE_SOCIAL_ID = id("5", 1);
/** Friday Mornings: for women at levels 2 to 4, its week under way today (FIXTURE_TODAY is a Friday). */
export const FIXTURE_FRIDAY_SOCIAL_ID = id("5", 2);
/** Summer Evenings: ended. */
export const FIXTURE_ENDED_SOCIAL_ID = id("5", 3);
/** Club Night's open week: one court this week, so four play, two wait, with a Maybe and a guest. */
export const FIXTURE_OPEN_WEEK = "2026-11-26";
/** Club Night's last week played, with its list: past weeks keep theirs. */
export const FIXTURE_PLAYED_WEEK = "2026-11-19";
/** Club Night's week called off, now past, its list kept: nobody played. */
export const FIXTURE_PAST_CANCELLED_WEEK = "2026-11-12";
/** Club Night's cancelled week, still to come. */
export const FIXTURE_CANCELLED_WEEK = "2026-12-03";
/** Friday Mornings' week under way: the river, round 1's score in and round 2 worked out from it. */
export const FIXTURE_STARTED_WEEK = FIXTURE_TODAY;
/** Friday Mornings' last week played, every round's score in: members see past weeks with their scores. */
export const FIXTURE_FRIDAY_PLAYED_WEEK = "2026-11-13";
/** Friday Mornings' next week, opened early by Nia: Jo's kept out of it by gender, and Sam by having no level. */
export const FIXTURE_FRIDAY_OPEN_WEEK = "2026-11-27";
/**
 * Club Night's week opened early, drawn on two courts for eight, before Sam went Maybe with nobody waiting: seven
 * hold places, one is empty, and the list's cut leaves three of them waiting. Ella, fifth, plays by the draw.
 */
export const FIXTURE_EMPTY_PLACE_WEEK = "2026-12-10";
/**
 * Club Night's week opened early, drawn with a singles court beside the doubles on its courts 3 and 6, then court 6
 * dropped from it: the draw's out of date, and Ella and Chris, on its singles court, would wait if it's made again.
 */
export const FIXTURE_OUT_OF_DATE_WEEK = "2026-12-17";
/** Nia Brooks: a Social manager of Riverside and nothing else. Runs Friday Mornings. */
export const FIXTURE_SOCIAL_MANAGER = nia.email!;

/**
 * Riverside's players from its past results, held by no one, for its managers: one with a name a member has too, and
 * one the Admin gave a Level. Hillside has none.
 */
export const fixtureUnclaimedPlayers: Record<string, Schemas["UnclaimedPlayer"][]> = {
  [RIVERSIDE.id]: [
    { playerId: id("4", 1), name: "Ruth Lane", level: 2, doublesRating: 1_288, singlesRating: 1_312 },
    { playerId: id("4", 2), name: "Sam Morgan", level: null, doublesRating: 1_512, singlesRating: 1_506 },
  ],
  [HILLSIDE.id]: [],
};

/**
 * Each Club's Past results, as its Admin sees them: Riverside's saved, with rows it couldn't read, and a preview to look
 * over, with a name a member and one of the players from the saved results share, and new names; Hillside has none.
 */
export const fixturePastResults: Record<string, Schemas["GetPastResultsResponse"]> = {
  [RIVERSIDE.id]: {
    saved: {
      id: "00000000-0000-4000-8000-0000000005a1",
      uploadedAt: "2026-11-02T10:15:00Z",
      counted: 412,
      from: "2025-11-07",
      to: "2026-10-30",
      names: 58,
      matched: 58,
      sharedNames: [],
      newNames: [],
      refused: [
        { sheet: "Doubles", row: 37, reason: "PlayerMissing" },
        { sheet: "Doubles", row: 118, reason: "DateTooOld" },
        { sheet: "Singles", row: 9, reason: "ScoreMissing" },
      ],
    },
    preview: {
      id: "00000000-0000-4000-8000-0000000005a2",
      uploadedAt: "2026-11-19T18:40:00Z",
      counted: 430,
      from: "2025-11-21",
      to: "2026-11-13",
      names: 60,
      matched: 56,
      sharedNames: [
        {
          name: "Sam Morgan",
          players: [
            { playerId: sam.playerId, name: sam.name, email: sam.email, level: sam.level },
            { playerId: id("4", 2), name: "Sam Morgan", email: null, level: null },
          ],
        },
      ],
      newNames: ["Dee Hart", "Fin Hollis", "Gus Reid"],
      refused: [{ sheet: "Doubles", row: 52, reason: "SamePersonTwice" }],
    },
    players: [
      { playerId: sam.playerId, name: sam.name, email: sam.email, level: sam.level },
      { playerId: id("4", 1), name: "Ruth Lane", email: null, level: 2 },
      { playerId: id("4", 2), name: "Sam Morgan", email: null, level: null },
    ],
    earlierPicks: [{ name: "gus reid", playerId: id("4", 1) }],
  },
  [HILLSIDE.id]: { saved: null, preview: null, players: [], earlierPicks: [] },
};

const clubCourt = (
  n: number,
  surface: Schemas["CourtSurface"],
  lights: boolean,
  closures: Schemas["ClubCourtClosure"][] = [],
): Schemas["ClubCourt"] => ({ id: id("7", n), number: n, surface, lights, closures });

/**
 * Each Club's courts, by number: Riverside's six, court 6 to be closed for a week while it's resurfaced; Hillside
 * hasn't added any yet.
 */
export const fixtureCourts: Record<string, Schemas["ClubCourt"][]> = {
  [RIVERSIDE.id]: [
    clubCourt(1, "Acrylic", true),
    clubCourt(2, "Acrylic", true),
    clubCourt(3, "Astro", true),
    clubCourt(4, "Astro", true),
    clubCourt(5, "Astro", false),
    clubCourt(6, "Astro", false, [{ id: id("8", 1), firstDay: "2026-12-14", lastDay: "2026-12-20" }]),
  ],
  [HILLSIDE.id]: [],
};

/** Courts a Social or a week picks, by their numbers at Riverside, the top court first. None is closed on its weeks. */
const riversideCourts = (...numbers: number[]): Schemas["SocialCourt"][] =>
  numbers
    .flatMap((n) => fixtureCourts[RIVERSIDE.id].filter((court) => court.number === n))
    .map(({ id, number, surface, lights }) => ({ id, number, surface, lights, closure: null }));

type SocialFacts = Omit<
  Schemas["GetSocialResponse"],
  "managers" | "yourRatings" | "yourFollows" | "canManage" | "runsClub" | "nextSession" | "courtClashes"
>;

const socialOf = (n: number, facts: Omit<SocialFacts, "hasPastResults" | "id" | "clubId" | "clubName">): SocialFacts => ({
  hasPastResults: false,
  id: id("5", n),
  clubId: RIVERSIDE.id,
  clubName: RIVERSIDE.name,
  ...facts,
});

/** In the API's order: running first, by weekday and start, then ended. */
export const fixtureSocials: Record<string, SocialFacts> = Object.fromEntries(
  [
    socialOf(1, {
      name: "Thursday Club Night",
      weekday: "Thursday",
      startTime: "19:00:00",
      endTime: "21:00:00",
      roundMinutes: 30,
      // Its courts: the top court, the draw's court 1, is court 3.
      courts: riversideCourts(3, 4),
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      minLevel: null,
      maxLevel: null,
      gender: null,
      invitationOnly: false,
      keepScores: false,
      ratingWeight: "Half",
      drawsUseSocialRating: false,
      showRatingsToMembers: false,
      firstDate: "2026-10-01",
      endedAt: null,
    }),
    socialOf(2, {
      name: "Friday Mornings",
      weekday: "Friday",
      startTime: "10:00:00",
      endTime: "12:00:00",
      roundMinutes: 20,
      courts: riversideCourts(1, 2),
      format: "UpAndDownTheRiver",
      riverStart: "ByLevel",
      singles: "None",
      minLevel: 2,
      maxLevel: 4,
      gender: "Female",
      invitationOnly: false,
      keepScores: true,
      ratingWeight: "Half",
      drawsUseSocialRating: false,
      showRatingsToMembers: true,
      firstDate: "2026-11-06",
      endedAt: null,
    }),
    socialOf(3, {
      name: "Summer Evenings",
      weekday: "Wednesday",
      startTime: "18:30:00",
      endTime: "20:30:00",
      roundMinutes: 30,
      courts: riversideCourts(1, 2, 5),
      format: "NeighbouringCourts",
      riverStart: null,
      singles: "None",
      minLevel: null,
      maxLevel: null,
      gender: null,
      invitationOnly: false,
      keepScores: false,
      ratingWeight: "Half",
      drawsUseSocialRating: false,
      showRatingsToMembers: false,
      firstDate: "2026-06-03",
      endedAt: "2026-09-30T19:30:00Z",
    }),
  ].map((social) => [social.id, social]),
);

/**
 * Besides its Club's managers: by email, while they hold the Social manager
 * role.
 */
export const SOCIAL_RUNNERS: Record<string, string[]> = {
  [FIXTURE_SOCIAL_ID]: [jo.email!],
  [FIXTURE_FRIDAY_SOCIAL_ID]: [nia.email!],
};

/** What a week changed for itself, and the weeks cancelled. */
const ownWeeks: Record<string, Record<string, Partial<Schemas["SocialSessionSummary"]>>> = {
  [FIXTURE_SOCIAL_ID]: {
    [FIXTURE_PAST_CANCELLED_WEEK]: { status: "Cancelled" },
    [FIXTURE_OPEN_WEEK]: { courts: riversideCourts(3), note: "Just court 3 this week: the juniors have the rest.", changed: true },
    [FIXTURE_CANCELLED_WEEK]: { status: "Cancelled", note: "Off for the club's Christmas party." },
    [FIXTURE_EMPTY_PLACE_WEEK]: { status: "Open" },
    // Drawn on courts 3 and 6, then court 6 dropped: the week plays on court 3 alone.
    [FIXTURE_OUT_OF_DATE_WEEK]: {
      status: "Open",
      courts: riversideCourts(3),
      note: "Bring a towel: court 3's still wet.",
      changed: true,
    },
  },
  [FIXTURE_FRIDAY_SOCIAL_ID]: {
    [FIXTURE_FRIDAY_OPEN_WEEK]: { status: "Open" },
  },
};

const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Every week of a Social on FIXTURE_TODAY, at mid-morning: from its first date to four weeks ahead (`Social.WeeksAhead`),
 * or to its end. Fixed, not worked out by the API's rules: today's week is under way, the first week after the last one
 * played is open, and what `ownWeeks` gives a week stands.
 */
export function fixtureSocialWeeks(socialId: string): Schemas["SocialSessionSummary"][] {
  const social = fixtureSocials[socialId];
  if (!social) return [];
  const last = social.endedAt ? social.endedAt.slice(0, 10) : addDays(FIXTURE_TODAY, 7 * 4);
  const weeks: Schemas["SocialSessionSummary"][] = [];
  for (let date = social.firstDate; date <= last; date = addDays(date, 7)) {
    const own = ownWeeks[socialId]?.[date] ?? {};
    const before = weeks.findLast((week) => week.status !== "Cancelled")?.status;
    const status: Schemas["SocialSessionStatus"] =
      date < FIXTURE_TODAY
        ? "Ended"
        : date === FIXTURE_TODAY
          ? "Started"
          : before === undefined || before === "Ended"
            ? "Open"
            : "Upcoming";
    weeks.push({
      date,
      startTime: social.startTime,
      endTime: social.endTime,
      courts: social.courts,
      format: social.format,
      riverStart: social.riverStart,
      singles: social.singles,
      roundMinutes: social.roundMinutes,
      keepScores: social.keepScores,
      note: null,
      changed: false,
      ...own,
      status: own.status ?? status,
    });
  }
  return weeks;
}

const entry = (
  n: number,
  who: FixtureMember | { guest: string; level: number | null },
  happyToPlaySingles = false,
  genderUnset = false,
  here: { rating: number; games: number } | null = null,
): Schemas["SocialListEntry"] =>
  "guest" in who
    ? {
        id: id("6", n),
        playerId: null,
        name: who.guest,
        guest: true,
        happyToPlaySingles: false,
        socialRating: null,
        details: { level: who.level, gender: null, rating: levelStart(who.level), ratingResults: null, socialGames: 0, genderUnset: false },
      }
    : {
        id: id("6", n),
        playerId: who.playerId,
        name: who.name,
        guest: false,
        happyToPlaySingles,
        socialRating: here?.rating ?? null,
        details: {
          level: who.level,
          gender: who.gender,
          rating: levelStart(who.level),
          ratingResults: null,
          socialGames: here?.games ?? 0,
          genderUnset,
        },
      };

/** The Social that keeps scores: from last week's rounds. */
export const fixtureFridayRatings: Record<string, { rating: number; games: number }> = {
  [alex.playerId]: { rating: 1509, games: 6 },
  [nia.playerId]: { rating: 1494, games: 6 },
  [ella.playerId]: { rating: 1312, games: 6 },
  [sam.playerId]: { rating: 1491, games: 6 },
};

const friday = (n: number, who: FixtureMember, genderUnset = false): Schemas["SocialListEntry"] =>
  entry(n, who, false, genderUnset, fixtureFridayRatings[who.playerId]);

/** Each week's list as its managers see it, its places cut as the API cuts them. A week not here has nobody on it. */
export const fixtureSocialLists: Record<string, Record<string, Schemas["SocialSessionList"]>> = {
  [FIXTURE_SOCIAL_ID]: {
    // One court this week: Jo, Nia, Alex and a guest play. Ella and Chris both ticked singles, but no court is free.
    [FIXTURE_OPEN_WEEK]: {
      playing: [entry(1, jo), entry(2, nia, true), entry(3, alex), entry(4, { guest: "Pat Visitor", level: 5 })],
      waiting: [entry(5, ella, true), entry(6, chris, true)],
      maybes: [entry(7, sam)],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Called off with its list as it stood: four in, so one court, and Sam a Maybe.
    [FIXTURE_PAST_CANCELLED_WEEK]: {
      playing: [entry(31, jo), entry(32, nia), entry(33, alex), entry(34, ella)],
      waiting: [],
      maybes: [entry(35, sam)],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Played on its usual two courts: five came, so one court of four, and Ella, the fifth, had no place.
    [FIXTURE_PLAYED_WEEK]: {
      playing: [entry(21, jo), entry(22, nia), entry(23, alex), entry(24, chris)],
      waiting: [entry(25, ella, true)],
      maybes: [],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Opened early, and drawn. Seven In on two courts: the list's cut fills one, and three wait, though all seven hold
    // a place in the draw.
    [FIXTURE_EMPTY_PLACE_WEEK]: {
      playing: [entry(41, jo), entry(42, nia), entry(43, alex), entry(44, chris)],
      waiting: [entry(45, ella, true), entry(46, { guest: "Pat Visitor", level: 5 }), entry(47, { guest: "Robin Fairway", level: null })],
      maybes: [entry(48, sam)],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Opened early, and drawn on two courts. One court now: four play by the list, and Ella and Chris, who both ticked
    // singles, wait.
    [FIXTURE_OUT_OF_DATE_WEEK]: {
      playing: [entry(51, jo), entry(52, nia, true), entry(53, alex), entry(54, { guest: "Pat Visitor", level: 5 })],
      waiting: [entry(55, ella, true), entry(56, chris, true)],
      maybes: [],
      doublesCourts: 1,
      singlesCourts: 0,
    },
  },
  [FIXTURE_FRIDAY_SOCIAL_ID]: {
    // For women: Sam's gender isn't set, so the managers see it marked. Nia added Sam, who has no level yet.
    [FIXTURE_STARTED_WEEK]: {
      playing: [friday(11, alex), friday(12, nia), friday(13, ella), friday(14, sam, true)],
      waiting: [],
      maybes: [],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Last week's, played: the same four, every score in.
    [FIXTURE_FRIDAY_PLAYED_WEEK]: {
      playing: [friday(61, alex), friday(62, nia), friday(63, ella), friday(64, sam, true)],
      waiting: [],
      maybes: [],
      doublesCourts: 1,
      singlesCourts: 0,
    },
    // Opened early: two in so far, too few for a court, so both wait. Alex hasn't replied.
    [FIXTURE_FRIDAY_OPEN_WEEK]: {
      playing: [],
      waiting: [entry(15, nia), entry(16, ella)],
      maybes: [],
      doublesCourts: 0,
      singlesCourts: 0,
    },
  },
};

/**
 * A week's draw as the API stores it: each place's holder, by its id on the week's list, or none when it's
 * empty; and each round's games, as places. The mock names them from the list, as the API does.
 */
export interface FixtureDraw {
  format: Schemas["SocialFormat"];
  riverStart: Schemas["RiverStart"];
  roundCount: number;
  doublesCourts: number;
  singlesCourts: number;
  madeAt: string;
  /** Place 1 first. */
  holders: (string | null)[];
  /**
   * Each round's games: court, each side's places, and the games each side won where the week keeps scores. The river
   * has a round for each one whose scores are all in, and the one after it.
   */
  rounds: { court: number; singles?: boolean; side1: number[]; side2: number[]; score?: [number, number] }[][];
  outOfDate: boolean;
}

/**
 * The weeks with a draw, which the screens' snapshots read: Club Night's open week, a full redraw on its one court with
 * a guest; two Club Night weeks opened early, one with an empty place and one out of date, with a singles court; and on
 * Friday Mornings, the river by level, the week under way with round 1's score in and round 2 to play, and the Friday
 * already played. Each is as the API would draw it: round 1 by level, the guest Pat the strongest by Rating.
 */
export const fixtureSocialDraws: Record<string, Record<string, FixtureDraw>> = {
  [FIXTURE_SOCIAL_ID]: {
    // Pat (Rating 3), Jo (Level 4), Nia and Alex (Level 3): Pat and Alex against Jo and Nia, then Pat and Nia against Jo and Alex, in turn.
    [FIXTURE_OPEN_WEEK]: {
      format: "FullRedraw",
      riverStart: null,
      roundCount: 4,
      doublesCourts: 1,
      singlesCourts: 0,
      madeAt: "2026-11-19T21:30:00Z",
      holders: [id("6", 1), id("6", 2), id("6", 3), id("6", 4)],
      rounds: [
        [{ court: 1, side1: [4, 3], side2: [1, 2] }],
        [{ court: 1, side1: [4, 2], side2: [1, 3] }],
        [{ court: 1, side1: [4, 3], side2: [1, 2] }],
        [{ court: 1, side1: [4, 2], side2: [1, 3] }],
      ],
      outOfDate: false,
    },
    // Drawn for eight; Sam, the eighth, went Maybe with nobody waiting, so place 8 is empty in every round.
    [FIXTURE_EMPTY_PLACE_WEEK]: {
      format: "FullRedraw",
      riverStart: null,
      roundCount: 4,
      doublesCourts: 2,
      singlesCourts: 0,
      madeAt: "2026-11-20T09:00:00Z",
      holders: [id("6", 41), id("6", 42), id("6", 43), id("6", 44), id("6", 45), id("6", 46), id("6", 47), null],
      rounds: [
        [
          { court: 1, side1: [6, 2], side2: [7, 1] },
          { court: 2, side1: [3, 8], side2: [4, 5] },
        ],
        [
          { court: 1, side1: [6, 4], side2: [1, 3] },
          { court: 2, side1: [7, 5], side2: [2, 8] },
        ],
        [
          { court: 1, side1: [6, 8], side2: [2, 4] },
          { court: 2, side1: [7, 3], side2: [1, 5] },
        ],
        [
          { court: 1, side1: [1, 7], side2: [6, 5] },
          { court: 2, side1: [2, 3], side2: [4, 8] },
        ],
      ],
      outOfDate: false,
    },
    // Drawn on two courts: four doubles, and the singles court in turns among Nia, Ella and Chris, who ticked it.
    [FIXTURE_OUT_OF_DATE_WEEK]: {
      format: "FullRedraw",
      riverStart: null,
      roundCount: 4,
      doublesCourts: 1,
      singlesCourts: 1,
      madeAt: "2026-11-20T09:05:00Z",
      holders: [id("6", 51), id("6", 52), id("6", 53), id("6", 54), id("6", 55), id("6", 56)],
      rounds: [
        [
          { court: 1, side1: [4, 3], side2: [1, 2] },
          { court: 2, singles: true, side1: [5], side2: [6] },
        ],
        [
          { court: 1, side1: [4, 6], side2: [1, 3] },
          { court: 2, singles: true, side1: [2], side2: [5] },
        ],
        [
          { court: 1, side1: [1, 5], side2: [4, 3] },
          { court: 2, singles: true, side1: [2], side2: [6] },
        ],
        [
          { court: 1, side1: [4, 2], side2: [1, 3] },
          { court: 2, singles: true, side1: [5], side2: [6] },
        ],
      ],
      outOfDate: true,
    },
  },
  [FIXTURE_FRIDAY_SOCIAL_ID]: {
    // The river by level: Alex and Nia (Level 3), Ella (2), Sam (none). Round 1's score is in: Alex and Sam won,
    // so on one court they stay, and so do Nia and Ella, the pairs split; round 2 waits for its score.
    [FIXTURE_STARTED_WEEK]: {
      format: "UpAndDownTheRiver",
      riverStart: "ByLevel",
      roundCount: 6,
      doublesCourts: 1,
      singlesCourts: 0,
      madeAt: "2026-11-19T12:00:00Z",
      holders: [id("6", 11), id("6", 12), id("6", 13), id("6", 14)],
      rounds: [[{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 4] }], [{ court: 1, side1: [1, 3], side2: [2, 4] }]],
      outOfDate: false,
    },
    // Last week, played with every score in: six rounds of the river on one court, each from the one before.
    [FIXTURE_FRIDAY_PLAYED_WEEK]: {
      format: "UpAndDownTheRiver",
      riverStart: "ByLevel",
      roundCount: 6,
      doublesCourts: 1,
      singlesCourts: 0,
      madeAt: "2026-11-12T12:00:00Z",
      holders: [id("6", 61), id("6", 62), id("6", 63), id("6", 64)],
      rounds: [
        [{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 4] }],
        [{ court: 1, side1: [1, 3], side2: [2, 4], score: [3, 6] }],
        [{ court: 1, side1: [1, 2], side2: [3, 4], score: [6, 2] }],
        [{ court: 1, side1: [1, 4], side2: [2, 3], score: [6, 3] }],
        [{ court: 1, side1: [1, 3], side2: [2, 4], score: [5, 6] }],
        [{ court: 1, side1: [1, 2], side2: [3, 4], score: [6, 4] }],
      ],
      outOfDate: false,
    },
  },
};

/**
 * None of the fixture's Socials is invitation only: Thursday Club Night keeps
 * its list for when it is again.
 */
export const fixtureInvitations: Record<string, string[]> = {
  [FIXTURE_SOCIAL_ID]: [alex.playerId, nia.playerId],
};

/** Whom a Social's limits keep out, by Social and Player, as the API would answer. */
export const fixtureKeptOut: Record<string, Record<string, Schemas["SocialLimit"]>> = {
  [FIXTURE_FRIDAY_SOCIAL_ID]: { [jo.playerId]: "Gender", [sam.playerId]: "NoLevel" },
};

export const fixtureNotifications: Record<string, Schemas["NotificationSummary"][]> = {
  [FIXTURE_MEMBER]: [
    {
      id: id("7", 1),
      title: "You're invited to Thursday Club Night",
      lines: [
        "Sam Morgan is invited to Thursday Club Night at Riverside Tennis Club.",
        "Thursdays, 19:00–21:00",
        "Say you're in for the weeks you can play.",
      ],
      link: { text: "See the social", path: `/socials/${FIXTURE_SOCIAL_ID}` },
      sentAt: "2026-11-20T09:15:00+00:00",
      read: false,
    },
    {
      id: id("7", 2),
      title: "Your game's on: Thu 19 Nov, 18:30",
      lines: [
        `${chris.name} set the date for your game.`,
        `${chris.name} v ${alex.name}`,
        "Thu 19 Nov, 18:30 · 6 - astro",
        `${summerLadder.name}, ${RIVERSIDE.name}`,
      ],
      link: { text: "See the game", path: `/games/${G.chrisAlex}` },
      sentAt: "2026-11-16T20:40:00+00:00",
      read: true,
    },
  ],
};

export const FIXTURE_COACHES: Schemas["CoachSummary"][] = [
  { id: id("1", 1), name: "Casey Lane", email: "casey.lane@example.com", about: "Runs the adult groups. Email any time." },
];

const coachingPlayers = (members: FixtureMember[]): Schemas["NamedPlayer"][] =>
  members.map(({ playerId, name }) => ({ id: playerId, name }));

const coachingWeek = (
  date: string,
  { players = [], maybes = [], cancelled = false }: { players?: FixtureMember[]; maybes?: FixtureMember[]; cancelled?: boolean } = {},
): Schemas["ManagedCoachingWeek"] => ({
  date,
  cancelled,
  started: false,
  players: coachingPlayers(players),
  maybes: coachingPlayers(maybes),
});

const FOR_ANYONE = { minLevel: null, maxLevel: null, takesReplies: true };

/**
 * Riverside's: a small group with a full week to come, a juniors' one with a week called off, and one for some levels that
 * takes no replies.
 */
export const fixtureCoaching: Schemas["ManagedCoachingSession"][] = [
  {
    id: id("2", 1),
    name: "Mini Tennis",
    audience: "Juniors",
    weekday: "Saturday",
    startTime: "09:30:00",
    endTime: "10:30:00",
    places: null,
    note: "Ages 5 to 8. We have rackets to borrow.",
    ...FOR_ANYONE,
    weeks: [
      coachingWeek("2026-11-21", { players: [ella] }),
      coachingWeek("2026-11-28", { cancelled: true }),
      coachingWeek("2026-12-05"),
      coachingWeek("2026-12-12"),
    ],
  },
  {
    id: id("2", 2),
    name: "Improvers",
    audience: "Adults",
    weekday: "Tuesday",
    startTime: "19:00:00",
    endTime: "20:30:00",
    places: 3,
    note: null,
    ...FOR_ANYONE,
    weeks: [
      coachingWeek("2026-11-24", { players: [alex, sam], maybes: [nia] }),
      coachingWeek("2026-12-01", { players: [sam, chris, jo], maybes: [alex] }),
      coachingWeek("2026-12-08"),
      coachingWeek("2026-12-15"),
    ],
  },
  {
    id: id("2", 3),
    name: "Cardio Tennis",
    audience: "Adults",
    weekday: "Thursday",
    startTime: "18:00:00",
    endTime: "19:00:00",
    places: null,
    note: "No need to book: turn up and pay the coach.",
    minLevel: 3,
    maxLevel: 5,
    takesReplies: false,
    weeks: [
      coachingWeek("2026-11-19"),
      coachingWeek("2026-11-26", { cancelled: true }),
      coachingWeek("2026-12-03"),
      coachingWeek("2026-12-10"),
    ],
  },
];

const challenged = (member: FixtureMember, side: 1 | 2, hasAccepted = true): Omit<Schemas["ChallengePlayerView"], "isYours"> => ({
  playerId: member.playerId,
  name: member.name,
  side,
  hasAccepted,
});

/** In Riverside: one Alex is asked to, one that's on, one with Chris's score to confirm, and one that's settled. */
export const FIXTURE_CHALLENGE_IDS = { asked: id("3", 1), on: id("3", 2), scored: id("3", 3), settled: id("3", 4) } as const;
type FixtureChallenge = Omit<Schemas["ChallengeView"], "players"> & { players: Omit<Schemas["ChallengePlayerView"], "isYours">[] };
const CHALLENGE = {
  clubId: RIVERSIDE.id,
  clubName: RIVERSIDE.name,
  endedById: null,
  today: FIXTURE_TODAY,
  timeZone: TIME_ZONE,
  score: null,
};
export const fixtureChallenges: FixtureChallenge[] = [
  {
    ...CHALLENGE,
    id: FIXTURE_CHALLENGE_IDS.asked,
    kind: "Friendly",
    state: "Waiting",
    date: "2026-11-25",
    startTime: "18:30:00",
    court: "6 - astro",
    scoreFormat: { gamesPerSet: 6, setsPerGame: 3, matchTiebreakDecider: true },
    createdById: jo.playerId,
    players: [challenged(jo, 1), challenged(alex, 2, false)],
  },
  {
    ...CHALLENGE,
    id: FIXTURE_CHALLENGE_IDS.on,
    kind: "Private",
    state: "On",
    date: "2026-11-28",
    startTime: null,
    court: null,
    scoreFormat: null,
    createdById: alex.playerId,
    players: [challenged(alex, 1), challenged(nia, 1), challenged(chris, 2), challenged(ella, 2)],
  },
  {
    ...CHALLENGE,
    id: FIXTURE_CHALLENGE_IDS.scored,
    kind: "Friendly",
    state: "On",
    date: "2026-11-19",
    startTime: "19:00:00",
    court: null,
    scoreFormat: null,
    createdById: alex.playerId,
    players: [challenged(alex, 1), challenged(chris, 2)],
    score: {
      sets: [{ first: 9, second: 12, firstTiebreak: null, secondTiebreak: null }],
      winner: 2,
      retired: false,
      enteredSide: 2,
      enteredById: chris.playerId,
      status: "Waiting",
      answerBy: "2026-11-22T21:10:00Z",
      version: 1,
    },
  },
  {
    ...CHALLENGE,
    id: FIXTURE_CHALLENGE_IDS.settled,
    kind: "Private",
    state: "On",
    date: "2026-11-12",
    startTime: null,
    court: null,
    scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
    createdById: alex.playerId,
    players: [challenged(alex, 1), challenged(jo, 2)],
    score: {
      sets: [{ first: 6, second: 3, firstTiebreak: null, secondTiebreak: null }],
      winner: 1,
      retired: false,
      enteredSide: 1,
      enteredById: alex.playerId,
      status: "Approved",
      answerBy: null,
      version: 2,
    },
  },
];
export const FIXTURE_CHALLENGE_LAST_DAY = "2026-12-20";
