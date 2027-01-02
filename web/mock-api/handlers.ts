import type { components, paths } from "@/lib/api/schema";
import { isJoinCode } from "@/lib/join";
import { isDoubles, sidesOf } from "@/lib/league";
import { HttpResponse } from "msw";
import { createOpenApiHttp } from "openapi-msw";
import {
  CLUBS,
  FIXTURE_ADMIN,
  FIXTURE_JOIN_CODE,
  FIXTURE_MANAGER,
  FIXTURE_COACHES,
  RIVERSIDE,
  FIXTURE_TODAY,
  fixtureChallenges,
  FIXTURE_CHALLENGE_LAST_DAY,
  fixtureCoaching,
  FIXTURE_MEMBER,
  FIXTURE_UNANSWERED,
  FIXTURE_USER_IDS,
  LEAGUE_RUNNERS,
  LEAGUES_BY_START,
  STAGE_CLOSED,
  TIME_ZONE,
  fixtureCloses,
  fixtureCourts,
  fixtureGameScores,
  fixtureLadders,
  fixtureLeaguePages,
  fixtureLeagueStarts,
  fixtureMembers,
  fixtureNotifications,
  fixturePastResults,
  fixtureUnclaimedPlayers,
  fixturePlayersOf,
  isFixturePlayer,
  fixtureUsers,
  fixtureDateSetBy,
  fixtureStageDays,
  fixtureDefaultTimes,
  fixtureGameAvailability,
  fixtureSubstitutes,
  SOCIAL_RUNNERS,
  fixtureInvitations,
  fixtureKeptOut,
  fixtureSocialDraws,
  fixtureSocialLists,
  fixtureSocialWeeks,
  fixtureFridayRatings,
  fixtureSocials,
  FIXTURE_FRIDAY_SOCIAL_ID,
  type FixtureDraw,
  type FixtureSubstitute,
} from "./fixture";

/**
 * The mock API's answers (ADR-0009): reads of the fixed world in
 * fixture.ts, as the real API would answer the User signed in, typed against
 * the committed OpenAPI schema, so the mock can't drift from the contract
 * silently. It changes nothing: server.ts refuses every write but signing in
 * and out. Nor does it check who asks: who may see what is the API's rule, so
 * a read answers anyone with the fixture's data. Where the fixture's own state
 * has the API refuse, such as a started League's start, it answers as the API
 * does. Behaviour is tested against the real API; this is for the snapshots,
 * and for looking at the app without it.
 *
 * Mock sign-in has no inbox: the link goes to this server's log, any token
 * redeems, and the session is the token. A token that is an email address
 * signs in as that User: one of fixture.ts's personas, or anyone else, who
 * holds nothing.
 */
const http = createOpenApiHttp<paths>();

type CandidatesResolver = Parameters<typeof http.get<"/games/{gameId}/substitute-candidates">>[1];
type CandidatesReply = Parameters<CandidatesResolver>[0]["response"];

type Schemas = components["schemas"];

// Session tokens must survive a cookie round trip unencoded, like the real API's base64url ones.
const SESSION_PREFIX = "mock-session.";
let sessions = 0;

function emailOf(request: Request): string | undefined {
  const bearer = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  if (!bearer?.startsWith(SESSION_PREFIX)) return undefined;
  const remembered = Buffer.from(bearer.slice(SESSION_PREFIX.length).split(".")[0], "base64url").toString();
  return remembered.includes("@") ? remembered.toLowerCase() : "player@example.com";
}

const problemJson = { headers: { "Content-Type": "application/problem+json" } };
const wholeList = (total: number): Schemas["PageInfo"] => ({ total, offset: 0, limit: null });

interface Roles {
  admin: boolean;
  manages: (clubId: string) => boolean;
  leagueManagerIn: (clubId: string) => boolean;
  socialManagerIn: (clubId: string) => boolean;
  coachingManagerIn: (clubId: string) => boolean;
  runs: (league: Schemas["GetLeagueResponse"]) => boolean;
  runsSocial: (social: { id: string; clubId: string }) => boolean;
  managesAny: boolean;
  managesClub: boolean;
  managesSocials: boolean;
  managesCoaching: boolean;
}

/** As the API's roles say it (ADR-0003). */
function rolesOf(email: string): Roles {
  const admin = email === FIXTURE_ADMIN;
  // `manages` is about Leagues, as the API's is; `managesSocials` and `managesCoaching` say who runs those.
  const clubRoles = fixtureMembers[CLUBS[0].id].roles.filter(
    (role) => role.email === email && (role.role === "Manager" || role.role === "LeagueManager"),
  );
  const manages = (clubId: string): boolean =>
    admin || (fixtureMembers[clubId]?.roles ?? []).some((role) => role.email === email && role.role === "Manager");
  const leagueManagerIn = (clubId: string): boolean =>
    (fixtureMembers[clubId]?.roles ?? []).some((role) => role.email === email && role.role === "LeagueManager");
  const socialManagerIn = (clubId: string): boolean =>
    (fixtureMembers[clubId]?.roles ?? []).some((role) => role.email === email && role.role === "SocialManager");
  const coachingManagerIn = (clubId: string): boolean =>
    (fixtureMembers[clubId]?.roles ?? []).some((role) => role.email === email && role.role === "CoachingManager");
  // A League is its Club's managers', and its League managers' while they hold the role, as a Social is.
  const runs = (league: Schemas["GetLeagueResponse"]): boolean =>
    manages(league.clubId) || (leagueManagerIn(league.clubId) && (LEAGUE_RUNNERS[league.id] ?? []).includes(email));
  // A Social is its Club's managers', and its Social managers' while they hold the role.
  const runsSocial = (social: { id: string; clubId: string }): boolean =>
    manages(social.clubId) || (socialManagerIn(social.clubId) && (SOCIAL_RUNNERS[social.id] ?? []).includes(email));
  return {
    admin,
    manages,
    leagueManagerIn,
    socialManagerIn,
    coachingManagerIn,
    runs,
    runsSocial,
    managesAny: admin || email === FIXTURE_MANAGER || clubRoles.length > 0,
    managesClub: admin || CLUBS.some((club) => manages(club.id)),
    managesSocials: admin || CLUBS.some((club) => manages(club.id) || socialManagerIn(club.id)),
    managesCoaching: admin || CLUBS.some((club) => manages(club.id) || coachingManagerIn(club.id)),
  };
}

/** Those with one of the login's Players in, or that one, as the login sees them: soonest first. */
function challengesOf(email: string, of?: string): Schemas["ChallengeView"][] {
  const yours = playerIdsOf(email);
  return fixtureChallenges
    .filter(({ players }) => players.some(({ playerId }) => (of ? playerId === of : yours.has(playerId))))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((challenge) => ({
      ...challenge,
      players: challenge.players.map((player) => ({ ...player, isYours: yours.has(player.playerId) })),
    }));
}

/**
 * One per login, named by its Players in the Club in name order, and an email
 * only for the Club's managers.
 */
function loginsOf(members: { userId: string; name: string; email: string }[], emails: boolean): Schemas["LeagueAddableManager"][] {
  const logins = new Map<string, Schemas["LeagueAddableManager"]>();
  for (const member of [...members].sort((a, b) => a.name.localeCompare(b.name))) {
    const login = logins.get(member.userId) ?? { userId: member.userId, names: [], email: emails ? member.email : null };
    logins.set(member.userId, { ...login, names: [...login.names, member.name] });
  }
  return [...logins.values()];
}

const playersOf = (email: string): Schemas["PlayerSummary"][] => fixturePlayersOf(email === FIXTURE_UNANSWERED ? FIXTURE_MEMBER : email);
const playerIdsOf = (email: string): Set<string> => new Set(playersOf(email).map((player) => player.id));
const isClub = (clubId: string): boolean => CLUBS.some((club) => club.id === clubId);

/** Its Club's members not in a Team or a waiting request. */
function partnerCandidates(league: (typeof LEAGUES_BY_START)[number], playerId: string): Schemas["LeaguePartner"][] {
  const busy = new Set([
    ...league.participants.filter((p) => p.teamId).map((p) => p.playerId),
    ...league.joinRequests.filter((r) => r.status === "Pending").flatMap((r) => [r.playerId, r.partner?.playerId ?? ""]),
  ]);
  return fixtureMembers[league.clubId].members
    .filter((m) => m.playerId !== playerId && !busy.has(m.playerId))
    .map(({ playerId: id, name }) => ({ playerId: id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const isMember = (playerId: string, clubId: string): boolean =>
  (fixtureMembers[clubId]?.members ?? []).some((m) => m.playerId === playerId);

/** Null once it has ended. */
const nextWeekOf = (socialId: string): Schemas["SocialSessionSummary"] | null =>
  fixtureSocialWeeks(socialId).find((week) => week.status !== "Ended" && week.status !== "Cancelled") ?? null;

function clubSocialsOf(clubId: string, email: string): Schemas["ClubSocial"][] {
  const roles = rolesOf(email);
  return Object.values(fixtureSocials)
    .filter((social) => social.clubId === clubId)
    .map(
      ({
        id,
        name,
        weekday,
        startTime,
        endTime,
        courts,
        format,
        riverStart,
        singles,
        minLevel,
        maxLevel,
        gender,
        invitationOnly,
        keepScores,
        endedAt,
      }) => ({
        id,
        name,
        weekday,
        startTime,
        endTime,
        courts,
        format,
        riverStart,
        singles,
        minLevel,
        maxLevel,
        gender,
        invitationOnly,
        keepScores,
        endedAt,
        nextSession: nextWeekOf(id),
        canManage: roles.runsSocial({ id, clubId }),
      }),
    );
}

/** Each name's details only for those who run it, and its rating there for members only where the Social shows them. */
function socialWeekOf(
  social: (typeof fixtureSocials)[string],
  week: Schemas["SocialSessionSummary"],
  email: string,
): Schemas["GetSocialSessionResponse"] {
  const runs = rolesOf(email).runsSocial(social);
  const list = fixtureSocialLists[social.id]?.[week.date] ?? { playing: [], waiting: [], maybes: [], doublesCourts: 0, singlesCourts: 0 };
  const names = (entries: Schemas["SocialListEntry"][]): Schemas["SocialListEntry"][] =>
    entries.map((entry) => ({
      ...entry,
      socialRating: runs || social.showRatingsToMembers ? entry.socialRating : null,
      details: runs ? entry.details : null,
    }));
  const answerOf = (playerId: string): Schemas["SocialAnswer"] | null =>
    list.playing.concat(list.waiting).some((entry) => entry.playerId === playerId)
      ? "In"
      : list.maybes.some((entry) => entry.playerId === playerId)
        ? "Maybe"
        : null;
  const yours = new Set(
    playersOf(email)
      .filter((player) => isMember(player.id, social.clubId))
      .map((player) => player.id),
  );
  const draw = drawOf(fixtureSocialDraws[social.id]?.[week.date], week, list, { runs, players: yours });
  return {
    ...week,
    socialId: social.id,
    socialName: social.name,
    clubId: social.clubId,
    canManage: runs,
    calledLately: false,
    // No two of the fixture's Socials have a court at the same time.
    courtClashes: [],
    list: { ...list, playing: names(list.playing), waiting: names(list.waiting), maybes: names(list.maybes) },
    draw: draw && { ...draw, nowIn: names(draw.nowIn), nowOut: names(draw.nowOut) },
    yourPlayers: playersOf(email)
      .filter((player) => isMember(player.id, social.clubId))
      .map((player) => ({
        playerId: player.id,
        name: player.name,
        answer: answerOf(player.id),
        happyToPlaySingles: [...list.playing, ...list.waiting, ...list.maybes].some(
          (e) => e.playerId === player.id && e.happyToPlaySingles,
        ),
        keptOutBy: fixtureKeptOut[social.id]?.[player.id] ?? null,
        rounds: roundsOf(draw, player.id),
      })),
  };
}

/** The same every time the mock answers. */
const gameIdOf = (date: string, round: number, court: number): string =>
  `00000000-0000-4000-8000-${date.replaceAll("-", "")}${String(round).padStart(2, "0")}${String(court).padStart(2, "0")}`;

/**
 * As the API answers it (`SocialDrawing.View`). `nowIn` is who the list places
 * with no place in the draw; `nowOut` who the draw places that the list now
 * leaves waiting.
 */
function drawOf(
  fixed: FixtureDraw | undefined,
  week: Schemas["SocialSessionSummary"],
  list: Schemas["SocialSessionList"],
  caller: { runs: boolean; players: ReadonlySet<string> },
): Schemas["SocialSessionDraw"] | null {
  if (!fixed) return null;
  // The courts the week plays on now: the draw's court 1 is the first, and one past them has none.
  const playing = week.courts;
  const scoring = week.keepScores && (week.status === "Started" || week.status === "Ended");
  const yours = (places: Schemas["SocialGamePlace"][]): boolean =>
    places.some((place) => place.playerId && caller.players.has(place.playerId));
  const ins = new Map([...list.playing, ...list.waiting].map((entry) => [entry.id, entry]));
  const placeOf = (n: number): Schemas["SocialGamePlace"] => {
    const holder = ins.get(fixed.holders[n - 1] ?? "");
    return holder
      ? { place: n, entryId: holder.id, playerId: holder.playerId, name: holder.name, guest: holder.guest, empty: false }
      : { place: n, entryId: null, playerId: null, name: null, guest: false, empty: true };
  };
  const [hours, minutes] = week.startTime.split(":").map(Number);
  const startOf = (round: number): string => {
    const at = hours * 60 + minutes + (round - 1) * week.roundMinutes;
    return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}:00`;
  };
  const held = new Set(fixed.holders.filter((holder): holder is string => holder !== null));
  const places = fixed.holders.map((_, index) => placeOf(index + 1));
  return {
    format: fixed.format,
    riverStart: fixed.riverStart,
    roundCount: fixed.roundCount,
    doublesCourts: fixed.doublesCourts,
    singlesCourts: fixed.singlesCourts,
    madeAt: fixed.madeAt,
    places,
    rounds: fixed.rounds.map((games, index) => ({
      round: index + 1,
      startTime: startOf(index + 1),
      games: games.map((game) => {
        const [side1, side2] = [game.side1.map(placeOf), game.side2.map(placeOf)];
        return {
          id: gameIdOf(week.date, index + 1, game.court),
          court: game.court,
          // By the week's courts now, as the API numbers them.
          courtNumber: playing[game.court - 1]?.number ?? null,
          singles: game.singles ?? false,
          side1,
          side2,
          score: game.score ? { side1: game.score[0], side2: game.score[1], version: 1 } : null,
          canScore: scoring && (caller.runs || yours([...side1, ...side2])),
        };
      }),
      scored: games.some((game) => game.score),
      // Nobody in the fixed data left after a round with a score, so each kept its holders as they are.
      places: games.some((game) => game.score) ? places : [],
      placesVersion: 1,
    })),
    outOfDate: fixed.outOfDate,
    nowIn: fixed.outOfDate ? list.playing.filter((entry) => !held.has(entry.id)) : [],
    nowOut: fixed.outOfDate ? list.waiting.filter((entry) => held.has(entry.id)) : [],
    canAddGames: fixed.format === "UpAndDownTheRiver" && scoring && (caller.runs || yours(places)),
    // The mock changes nothing, so its draws' places never move.
    placesVersion: 1,
  };
}

/** As the API gives them (`SocialDrawing.RoundsOf`). */
function roundsOf(draw: Schemas["SocialSessionDraw"] | null, playerId: string): Schemas["SocialPlayerRound"][] {
  return (draw?.rounds ?? []).flatMap((round) =>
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

type LeagueFacts = Pick<
  Schemas["GetLeagueResponse"],
  | "id"
  | "name"
  | "type"
  | "structure"
  | "startDate"
  | "endDate"
  | "stageLength"
  | "stageRoll"
  | "scoreFormat"
  | "divisionSize"
  | "standingsMode"
  | "confirmScores"
>;

const leagueFacts = (league: Schemas["GetLeagueResponse"]): LeagueFacts => ({
  id: league.id,
  name: league.name,
  type: league.type,
  structure: league.structure,
  startDate: league.startDate,
  endDate: league.endDate,
  stageLength: league.stageLength,
  stageRoll: league.stageRoll,
  scoreFormat: league.scoreFormat,
  divisionSize: league.divisionSize,
  standingsMode: league.standingsMode,
  confirmScores: league.confirmScores,
});

const teamOf = (league: Schemas["GetLeagueResponse"], playerId: string): string | null =>
  league.participants.find((participant) => participant.playerId === playerId)?.teamId ?? null;

const hasWithdrawn = (division: Schemas["LadderDivision"], teamIds: string[]): boolean =>
  division.competitors.some((competitor) => competitor.withdrawn && teamIds.includes(competitor.teamId));

interface FoundGame {
  league: Schemas["GetLeagueResponse"];
  ladder: Schemas["GetLeagueLadderResponse"];
  division: Schemas["LadderDivision"];
  game: Schemas["LadderGame"];
}

function gameById(gameId: string): FoundGame | undefined {
  for (const [leagueId, ladder] of Object.entries(fixtureLadders)) {
    for (const division of ladder.divisions) {
      const game = division.games.find((candidate) => candidate.id === gameId);
      if (game) return { league: fixtureLeaguePages[leagueId], ladder, division, game };
    }
  }
  return undefined;
}

/** None before a Game in the Division has a Score. */
function standingOf(division: Schemas["LadderDivision"], teamId: string): Schemas["PlayerGamesStanding"] | null {
  if (division.standings.every((standing) => standing.played === 0)) return null;
  const { rank, tied } = division.standings.find((standing) => standing.teamId === teamId)!;
  return { rank, tied, of: division.standings.length };
}

const namesOf = (division: Schemas["LadderDivision"], teamId: string): Schemas["LadderPlayer"][] =>
  division.competitors.find((competitor) => competitor.teamId === teamId)?.players ?? [];

/** One Team's, or in Foursomes a pair of Teams of one. */
const sidePlayers = (division: Schemas["LadderDivision"], teams: string[]): Schemas["LadderPlayer"][] =>
  teams.flatMap((teamId) => namesOf(division, teamId));

type GamePlayer = Schemas["GamePlayer"];

interface Lineup {
  subs: FixtureSubstitute[];
  regulars: GamePlayer[][];
  plays: GamePlayer[][];
}

const gamePlayers = (division: Schemas["LadderDivision"], teams: string[]): GamePlayer[] =>
  teams.flatMap((teamId) => {
    const withdrawn = division.competitors.some((c) => c.teamId === teamId && c.withdrawn);
    return namesOf(division, teamId).map((player) => ({ ...player, withdrawn }));
  });

/** As the API's GameLineup: `subFor` says whom a sub stands in for. */
function lineupOf(division: Schemas["LadderDivision"], game: Schemas["LadderGame"]): Lineup {
  const subs = fixtureSubstitutes[game.id] ?? [];
  const regulars = sidesOf(game).map((teams) => gamePlayers(division, teams));
  const plays = regulars.map((players) =>
    players.map((player) => {
      const sub = subs.find((candidate) => candidate.replaced.playerId === player.playerId);
      return sub
        ? { ...sub.substitute, withdrawn: player.withdrawn, subForPlayerId: player.playerId, subFor: player.name }
        : { ...player, subForPlayerId: null, subFor: null };
    }),
  );
  return { subs, regulars, plays };
}

/**
 * As the API's StageDates.LastDayToPick: once the Stage is held up past its
 * deadline, the next week from today, never past the League's end.
 */
function lastDayToPick(stageEnd: string, leagueEnd: string): string {
  if (FIXTURE_TODAY <= stageEnd) return stageEnd;
  const week = new Date(Date.parse(`${FIXTURE_TODAY}T00:00:00Z`) + 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return week < leagueEnd ? week : leagueEnd;
}

type GameAnswer = NonNullable<Schemas["GameOperationAnswer"]>;

/** The first answer that applies, in the order given; permitted if none does. */
const firstOf = (...answers: (GameAnswer | false)[]): GameAnswer =>
  answers.find((answer): answer is GameAnswer => answer !== false) ?? "permitted";

/**
 * As the API's GameRules answers each write. When several refusals apply, the
 * Game's own state comes before its Stage's (ADR-0017); already so comes after
 * every refusal.
 */
function operationsOf(
  { scored, notPlayed, stageClosed, sideWithdrawn }: { scored: boolean; notPlayed: boolean; stageClosed: boolean; sideWithdrawn: boolean },
  { playsInIt, runsLeague }: { playsInIt: boolean; runsLeague: boolean },
): Schemas["GameOperations"] {
  const player = (answer: GameAnswer): GameAnswer | null => (playsInIt ? answer : null);
  const manager = (answer: GameAnswer): GameAnswer | null => (runsLeague ? answer : null);
  const enter = firstOf(notPlayed && "not-played", scored && "already-scored", stageClosed && "stage-closed");
  return {
    enterScore: player(enter),
    correctScore: player(firstOf(notPlayed && "not-played", !scored && "not-scored", stageClosed && "stage-closed")),
    arrange: player(
      firstOf(notPlayed && "not-played", scored && "already-scored", sideWithdrawn && "side-withdrawn", stageClosed && "stage-closed"),
    ),
    recordScore: manager(enter),
    overrideScore: manager(firstOf(notPlayed && "not-played", !scored && "not-scored")),
    markNotPlayed: manager(firstOf(scored && "already-scored", stageClosed && "stage-closed", notPlayed && "already-so")),
    undoNotPlayed: manager(firstOf(stageClosed && "stage-closed", !notPlayed && "already-so")),
  };
}

/**
 * FIXTURE_UNANSWERED's lists fail, as the API's reads do when it's down, and so do a Game page's reads after the Game
 * itself: its Division's ladder and who could stand in. Anyone else's fall through to the handlers below (MSW docs,
 * "Return nothing"): an answer with no `return` lets the next one match.
 */
const unanswered = [
  "/players/:playerId/games",
  "/players/:playerId/leagues",
  "/socials",
  "/leagues/:leagueId/ladder",
  "/games/:gameId/substitute-candidates",
  "/games/:gameId/players/:playerId/substitute-candidates",
].map((path) =>
  http.untyped.get(path, ({ request }) =>
    emailOf(request) === FIXTURE_UNANSWERED
      ? HttpResponse.json({ title: "Service Unavailable", status: 503 }, { status: 503, ...problemJson })
      : undefined,
  ),
);

/** As the Acting Player or, with none, as a manager of the League. */
function substituteCandidates(gameId: string, acting: string | undefined, response: CandidatesReply): ReturnType<CandidatesResolver> {
  const found = gameById(gameId);
  if (!found) return response(404).empty();
  const { league, division, game } = found;
  const { regulars, plays } = lineupOf(division, game);
  const ownSide = acting ? regulars.find((side) => side.some((p) => p.playerId === acting)) : undefined;
  if (acting && !ownSide) {
    return response(403).json(
      {
        type: "not-on-side",
        title: "Only a Player on that side, or a manager of the League, can name a Substitute for them.",
        status: 403,
      },
      problemJson,
    );
  }
  const refused = (type: Schemas["RefusalCode"], title: string): ReturnType<CandidatesResolver> =>
    response(409).json({ type, title, status: 409 }, problemJson);
  if (game.score) return refused("already-scored", "This game has a score, so who played it is settled.");
  if (STAGE_CLOSED[league.id]) return refused("stage-closed", "This game's Stage has closed, so it isn't played any more.");
  if (game.notPlayed) return refused("not-played", "A manager marked this game as not played.");
  if (!league.substitutesAllowed) return refused("substitutes-off", "This League doesn't allow Substitutes.");
  if (!(ownSide ?? regulars.flat()).some((p) => !p.withdrawn)) {
    return refused("team-withdrawn", "Their Team has withdrawn from the League, so a Substitute doesn't play its games.");
  }
  const inGame = new Set([...regulars.flat(), ...plays.flat()].map((p) => p.playerId));
  const candidates = (fixtureMembers[league.clubId]?.members ?? [])
    .filter((member) => !inGame.has(member.playerId))
    .map(({ playerId, name }) => ({ playerId, name }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId));
  return response(200).json({ candidates, page: wholeList(candidates.length) });
}

const memberCoaching = (yours: string[]): Schemas["MemberCoachingSession"][] =>
  fixtureCoaching
    .map((session) => ({
      ...session,
      yourPlayerIds: fixtureMembers[RIVERSIDE.id].members
        .filter(
          ({ playerId, level }) =>
            yours.includes(playerId) &&
            (session.minLevel === null || (level !== null && level >= session.minLevel && level <= (session.maxLevel ?? level))),
        )
        .map(({ playerId }) => playerId),
      followingPlayerIds: [...new Set(session.weeks.flatMap(({ players, maybes }) => [...players, ...maybes].map(({ id }) => id)))].filter(
        (id) => yours.includes(id),
      ),
      weeks: session.weeks.map(({ players, maybes, ...week }) => ({
        ...week,
        playersIn: players.length,
        yourReplies: [
          ...players.map(({ id }) => ({ playerId: id, answer: "In" as const })),
          ...maybes.map(({ id }) => ({ playerId: id, answer: "Maybe" as const })),
        ].filter(({ playerId }) => yours.includes(playerId)),
      })),
    }))
    .filter((session) => session.yourPlayerIds.length > 0);

/** For every address: the mock sends no email to read one from. */
const MOCK_SIGN_IN_CODE = "12345678";

function newSession(email: string): Schemas["RedeemMagicLinkResponse"] {
  return {
    // The counter makes every sign-in its own session: base64url has no ".".
    token: `${SESSION_PREFIX}${Buffer.from(email).toString("base64url")}.${(sessions += 1)}`,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export const handlers = [
  ...unanswered,

  // In place of an email, as the real API's Log provider does: whoever runs the mock opens the link from its log.
  http.post("/auth/magic-link", async ({ request, response }) => {
    const { email, join } = await request.json();
    const link = new URL("/auth/verify", process.env.PUBLIC_BASE_URL ?? "http://localhost:3000");
    link.searchParams.set("token", email);
    if (isJoinCode(join)) link.searchParams.set("join", join);
    console.info(`[mock-api] Sign-in link: ${link.href}`);
    console.info(`[mock-api] Sign-in code: ${MOCK_SIGN_IN_CODE}`);
    // The address stands in for the key, as it does for the link's token, with no "." in it, as in the API's.
    return response(202).json({ requestKey: btoa(email), expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() });
  }),

  http.post("/auth/sessions", async ({ request, response }) => {
    const { token } = await request.json();
    return response(200).json(newSession(token));
  }),

  http.post("/auth/sessions/code", async ({ request, response }) => {
    const { requestKeys, code } = await request.json();
    if (code.replaceAll(" ", "") !== MOCK_SIGN_IN_CODE) {
      return response(401).json({ title: "Unauthorized", status: 401 }, problemJson);
    }
    return response(200).json(newSession(atob(requestKeys[0])));
  }),

  http.delete("/auth/sessions/current", ({ response }) => response(204).empty()),

  http.get("/auth/me", ({ request, response }) => {
    const email = emailOf(request);
    if (!email) {
      return response(401).json({ title: "Unauthorized", status: 401 }, problemJson);
    }
    const roles = rolesOf(email);
    return response(200).json({
      userId: FIXTURE_USER_IDS[email] ?? "00000000-0000-4000-8000-0000000000ff",
      email,
      admin: roles.admin,
      manages: roles.managesAny,
      managesClub: roles.managesClub,
      managesSocials: roles.managesSocials,
      managesCoaching: roles.managesCoaching,
    });
  }),

  // Everyone's notifications are on, as a new User's are.
  http.get("/notifications/preference", ({ request, response }) => {
    const email = emailOf(request);
    const roles = email && rolesOf(email);
    const runs = roles && (roles.managesAny || roles.managesSocials);
    // `managesSocials` covers Club managers and Admins.
    const managingPushed = Boolean(roles && roles.managesSocials);
    return email
      ? response(200).json({ on: true, games: true, socials: true, leagues: true, managing: runs ? true : null, managingPushed })
      : response(401).json({ title: "Unauthorized", status: 401 }, problemJson);
  }),

  // No push here, so Profiles leaves its switch out: what it shows depends on the browser. Its stories show each state.
  http.get("/notifications/device", ({ request, response }) =>
    emailOf(request)
      ? response(200).json({ on: false, publicKey: null })
      : response(401).json({ title: "Unauthorized", status: 401 }, problemJson),
  ),

  // Fixed, like the rest: marking them read answers, as their page does it by itself, and changes nothing.
  http.get("/notifications", ({ request, response }) => {
    const notifications = fixtureNotifications[emailOf(request) ?? ""] ?? [];
    return response(200).json({ notifications, page: wholeList(notifications.length) });
  }),
  http.get("/notifications/unread-count", ({ request, response }) =>
    response(200).json({ unread: (fixtureNotifications[emailOf(request) ?? ""] ?? []).filter((one) => !one.read).length }),
  ),
  http.put("/notifications/read", ({ response }) => response(204).empty()),

  http.get("/players", ({ request, response }) => {
    const players = playersOf(emailOf(request) ?? "");
    return response(200).json({ players, page: wholeList(players.length) });
  }),

  // The Player's Leagues with an open Stage: their Division and where they stand in it, their Games, and what holds the Stage up.
  http.get("/players/{playerId}/games", ({ params, response }) => {
    if (!isFixturePlayer(params.playerId)) return response(404).empty();
    const leagues = Object.entries(fixtureLadders)
      .filter(([leagueId, ladder]) => ladder.stage && !STAGE_CLOSED[leagueId])
      .flatMap(([leagueId, ladder]) => {
        const league = fixtureLeaguePages[leagueId];
        const teamId = teamOf(league, params.playerId);
        const division = ladder.divisions.find((candidate) => candidate.competitors.some((c) => c.teamId === teamId));
        if (!division || !teamId) return [];
        return [
          {
            leagueId,
            leagueName: ladder.name,
            clubName: ladder.clubName,
            stage: ladder.stage!,
            division: division.number,
            standing: standingOf(division, teamId),
            heldUp: ladder.heldUp,
            unscoredGames: ladder.awaiting.unscoredGameIds.length,
            openTies: ladder.awaiting.ties.length,
            partnersLeaving: ladder.awaiting.partnersLeaving.length,
            queriedScores: ladder.awaiting.queriedGameIds.length,
            games: division.games
              .filter((game) => sidesOf(game).flat().includes(teamId))
              .map((game) => {
                const [first, second] = sidesOf(game);
                const yourSide = first.includes(teamId) ? 1 : 2;
                const [ours, theirs] = yourSide === 1 ? [first, second] : [second, first];
                return {
                  gameId: game.id,
                  yourSide,
                  partners: sidePlayers(division, ours)
                    .filter((p) => p.playerId !== params.playerId)
                    .map((p) => p.name),
                  opponents: sidePlayers(division, theirs).map((p) => p.name),
                  score: game.score,
                  notPlayed: game.notPlayed,
                  date: game.date ?? null,
                  startTime: game.startTime ?? null,
                  court: game.court ?? null,
                  // Who stands in, and for whom.
                  substitutes: (fixtureSubstitutes[game.id] ?? []).map((sub) => ({
                    name: sub.substitute.name,
                    subForPlayerId: sub.replaced.playerId,
                    subFor: sub.replaced.name,
                  })),
                  withdrawn: hasWithdrawn(division, [...ours, ...theirs]),
                };
              }),
          },
        ];
      })
      .sort((a, b) => a.stage.endDate.localeCompare(b.stage.endDate) || a.leagueName.localeCompare(b.leagueName));
    // The Games the Player stands in for, while their Stage is open.
    const standingIn = Object.entries(fixtureSubstitutes).flatMap(([gameId, subs]) => {
      const found = gameById(gameId);
      const sub = subs.find((candidate) => candidate.substitute.playerId === params.playerId);
      if (!found || !sub || !found.ladder.stage || STAGE_CLOSED[found.league.id]) return [];
      const { regulars } = lineupOf(found.division, found.game);
      const [ours, theirs] = sub.side === 1 ? [regulars[0], regulars[1]] : [regulars[1], regulars[0]];
      return [
        {
          gameId,
          leagueId: found.league.id,
          leagueName: found.league.name,
          clubName: found.league.clubName,
          stage: found.ladder.stage,
          yourSide: sub.side,
          subForPlayerId: sub.replaced.playerId,
          subFor: sub.replaced.name,
          partners: ours.filter((p) => p.playerId !== sub.replaced.playerId).map((p) => p.name),
          opponents: theirs.map((p) => p.name),
          score: found.game.score,
          notPlayed: found.game.notPlayed,
          date: found.game.date ?? null,
          startTime: found.game.startTime ?? null,
          court: found.game.court ?? null,
          withdrawn: hasWithdrawn(found.division, sidesOf(found.game).flat()),
        },
      ];
    });
    return response(200).json({ leagues, standingIn, page: wholeList(leagues.length) });
  }),

  // The days a Player picked in a League's current Stage, each with its time, as the fixture writes them
  // out. Saving them is a write: 501.
  http.get("/leagues/{leagueId}/players/{playerId}/availability", ({ params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    const ladder = fixtureLadders[params.leagueId];
    if (!league?.participants.some((p) => p.playerId === params.playerId) || !ladder?.stage || STAGE_CLOSED[params.leagueId]) {
      return response(404).empty();
    }
    return response(200).json({
      stage: ladder.stage,
      days: fixtureStageDays[params.leagueId]?.[params.playerId] ?? [],
      lastDay: lastDayToPick(ladder.stage.endDate, league.endDate),
      today: FIXTURE_TODAY,
    });
  }),

  // A Player's default times. Saving them is a write: 501.
  http.get("/players/{playerId}/default-times", ({ params, response }) =>
    isFixturePlayer(params.playerId) ? response(200).json({ days: fixtureDefaultTimes[params.playerId] ?? [] }) : response(404).empty(),
  ),

  // The Leagues of the Player's Clubs, and the ones they're in.
  http.get("/players/{playerId}/leagues", ({ params, response }) => {
    if (!isFixturePlayer(params.playerId)) return response(404).empty();
    const playerId = params.playerId;
    // An ended League is nothing to join: only for a Player in it, or with a request on it, or named in a waiting one.
    const listed = (league: (typeof LEAGUES_BY_START)[number]): boolean =>
      fixtureLadders[league.id]?.ended !== true ||
      league.participants.some((p) => p.playerId === playerId) ||
      league.joinRequests.some((r) => r.playerId === playerId || (r.status === "Pending" && r.partner?.playerId === playerId));
    const leagues = LEAGUES_BY_START.filter(
      (league) => (isMember(playerId, league.clubId) || league.participants.some((p) => p.playerId === playerId)) && listed(league),
    ).map((league) => {
      const joinRequest = league.joinRequests.find((candidate) => candidate.playerId === playerId);
      const namedIn = league.joinRequests.find((candidate) => candidate.partner?.playerId === playerId && candidate.status === "Pending");
      const teamId = teamOf(league, playerId);
      const partner = teamId ? league.participants.find((p) => p.teamId === teamId && p.playerId !== playerId) : undefined;
      const ladder = fixtureLadders[league.id];
      const division = ladder?.divisions.find((candidate) => candidate.competitors.some((c) => c.teamId === teamId));
      const joined = league.participants.some((p) => p.playerId === playerId);
      const askable = isDoubles(league.type) && !joined && ladder?.ended !== true && !joinRequest && !namedIn;
      return {
        ...leagueFacts(league),
        clubId: league.clubId,
        clubName: league.clubName,
        timeZone: league.timeZone,
        participantCount: league.participants.length,
        joined,
        joinRequest: joinRequest
          ? {
              status: joinRequest.status,
              requestedAt: joinRequest.requestedAt,
              decidedAt: joinRequest.decidedAt,
              partnerName: joinRequest.partner?.name ?? null,
            }
          : null,
        partnerName: partner?.name ?? null,
        stage: league.stage,
        place:
          division && teamId
            ? {
                division: division.number,
                opponents: division.competitors
                  .filter((c) => c.teamId !== teamId)
                  .map((c) => ({ teamId: c.teamId, names: c.players.map((p) => p.name) })),
              }
            : null,
        partnerRequest: namedIn ? { playerId: namedIn.playerId, name: namedIn.name, requestedAt: namedIn.requestedAt } : null,
        // As its ladder says: an ended League has nothing left to leave.
        ended: ladder?.ended ?? false,
        partnerCandidates: askable ? partnerCandidates(league, playerId) : null,
      };
    });
    return response(200).json({ leagues, page: wholeList(leagues.length) });
  }),

  // The Club a join link is for; a link that's off, reset or unknown is a 404 alike.
  http.post("/join-links/club", async ({ request, response }) => {
    const { code } = await request.json();
    return code === FIXTURE_JOIN_CODE ? response(200).json({ clubId: CLUBS[0].id, clubName: CLUBS[0].name }) : response(404).empty();
  }),

  // The Clubs someone has a standing in: every one for an Admin.
  http.get("/clubs", ({ request, response }) => {
    const roles = rolesOf(emailOf(request) ?? "");
    const clubs = CLUBS.filter(
      (club) =>
        roles.manages(club.id) || roles.leagueManagerIn(club.id) || roles.socialManagerIn(club.id) || roles.coachingManagerIn(club.id),
    ).map((club) => ({
      ...club,
      canManage: roles.manages(club.id),
      canCreateLeagues: roles.manages(club.id) || roles.leagueManagerIn(club.id),
      canCreateSocials: roles.manages(club.id) || roles.socialManagerIn(club.id),
      canManageCoaching: roles.manages(club.id) || roles.coachingManagerIn(club.id),
      // The fixture's day, as for the free days: a page that starts from today shows the same date on every run.
      today: FIXTURE_TODAY,
    }));
    return response(200).json({ clubs, page: wholeList(clubs.length) });
  }),

  // A Club as its managers run it: its numbers, who's asking to join, and who holds which role. Everyone with a place
  // on a fixture League's ladder is still in its Club.
  http.get("/clubs/{clubId}", ({ params, response }) => {
    const club = CLUBS.find(({ id }) => id === params.clubId);
    if (!club) return response(404).empty();
    const { members, asking, invites, roles } = fixtureMembers[club.id];
    return response(200).json({
      ...club,
      memberCount: members.length,
      inviteCount: invites.length,
      pendingMembers: asking.map(({ playerId, name, email }) => ({ playerId, name, email })),
      roles,
      leaguesWithPlayersGone: [],
      usesWorkedOutRating: false,
      letsChallengesCount: true,
    });
  }),

  http.get("/clubs/{clubId}/members", ({ params, query, response }) => {
    const club = fixtureMembers[params.clubId];
    if (!club) return response(404).empty();
    const search = (query.get("q") ?? "").trim().toLowerCase();
    const level = query.get("level");
    const noLevel = query.get("noLevel") === "true";
    const gender = query.get("gender");
    const offset = Number(query.get("offset") ?? 0);
    const limit = Number(query.get("limit") ?? 50);
    const matching = club.members.filter(
      (member) =>
        member.name.toLowerCase().includes(search) &&
        (noLevel ? member.level === null : !level || String(member.level) === level) &&
        (!gender || member.gender === gender),
    );
    const members = matching.slice(offset, offset + limit).map((member) => ({
      ...member,
      roles: club.roles.filter(({ userId }) => userId === member.userId).map(({ role }) => role),
    }));
    return response(200).json({ members, formerGuestPlayers: [], page: { total: matching.length, offset, limit } });
  }),

  http.get("/clubs/{clubId}/members/{playerId}/guest-results", ({ params, query, response }) => {
    const player = fixtureMembers[params.clubId]?.members.find((member) => member.playerId === params.playerId);
    if (!player) return response(404).empty();
    const linked = query.get("linked") === "true";
    const guestName = "Alex Morgan";
    const search = query.get("q") || player.name;
    const results =
      linked || !guestName.toLowerCase().includes(search.toLowerCase())
        ? []
        : [
            {
              gameId: "11111111-1111-4111-8111-111111111111",
              place: 4,
              guestName,
              social: "Club night",
              date: "2026-11-12",
              round: 2,
              courtNumber: 6,
              gamesFor: 6,
              gamesAgainst: 2,
              linked,
            },
          ];
    return response(200).json({ playerName: player.name, former: false, results, page: { total: results.length, offset: 0, limit: 50 } });
  }),

  http.get("/clubs/{clubId}/invites", ({ params, response }) => {
    const club = fixtureMembers[params.clubId];
    if (!club) return response(404).empty();
    return response(200).json({ invites: club.invites, page: wholeList(club.invites.length) });
  }),

  // Riverside's link is on, Hillside's off, as the snapshots show.
  http.get("/clubs/{clubId}/join-link", ({ params, response }) =>
    isClub(params.clubId) ? response(200).json({ code: params.clubId === CLUBS[0].id ? FIXTURE_JOIN_CODE : null }) : response(404).empty(),
  ),

  // A Club's courts: to pick a Social's, and for its managers on Manage.
  http.get("/clubs/{clubId}/courts", ({ params, response }) => {
    const courts = fixtureCourts[params.clubId];
    if (!courts) return response(404).empty();
    return response(200).json({ courts, page: wholeList(courts.length) });
  }),

  // A Club's Past results, for an Admin.
  http.get("/clubs/{clubId}/past-results", ({ params, response }) => {
    const past = fixturePastResults[params.clubId];
    return past ? response(200).json(past) : response(404).empty();
  }),

  // A Club's players from its past results, held by no one, for its managers.
  http.get("/clubs/{clubId}/unclaimed-players", ({ params, response }) => {
    const players = fixtureUnclaimedPlayers[params.clubId];
    return players
      ? response(200).json({
          players,
          members: fixtureMembers[params.clubId].members.map(({ playerId, name, email, level }) => ({ playerId, name, email, level })),
          page: wholeList(players.length),
        })
      : response(404).empty();
  }),

  // A Club's Leagues: all of them for its managers, the ones they run for a League manager. Those that still need their
  // managers, or with `ended`, those whose ladder says they've ended and nobody's asking to join; each list counts those.
  http.get("/clubs/{clubId}/leagues", ({ request, params, response }) => {
    if (!isClub(params.clubId)) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const run = LEAGUES_BY_START.filter((league) => league.clubId === params.clubId && roles.runs(league));
    const hasEnded = (league: (typeof run)[number]): boolean => fixtureLadders[league.id]?.ended === true;
    const done = (league: (typeof run)[number]): boolean => hasEnded(league) && !league.joinRequests.some((r) => r.status === "Pending");
    const ended = new URL(request.url).searchParams.get("ended") === "true";
    const leagues = run
      .filter((league) => done(league) === ended)
      .map((league) => ({
        ...leagueFacts(league),
        participantCount: league.participants.length,
        pendingRequestCount: league.joinRequests.filter((r) => r.status === "Pending").length,
        stage: league.stage,
        ended: hasEnded(league),
      }));
    return response(200).json({ leagues, page: wholeList(leagues.length), endedCount: run.filter(done).length });
  }),

  // A Club's Socials: each says whether the caller runs it.
  http.get("/clubs/{clubId}/socials", ({ request, params, response }) => {
    if (!isClub(params.clubId)) return response(404).empty();
    const socials = clubSocialsOf(params.clubId, emailOf(request) ?? "");
    return response(200).json({ socials, page: wholeList(socials.length) });
  }),

  // The caller's: each Club their Players are in, by name, and each running Social's next week, as the two reads above
  // and below give them.
  http.get("/socials", ({ request, response }) => {
    const email = emailOf(request) ?? "";
    const clubs = [...CLUBS]
      .filter((club) => playersOf(email).some((player) => isMember(player.id, club.id)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((club) => ({
        ...club,
        socials: clubSocialsOf(club.id, email).map((social) => {
          const next = social.endedAt === null ? social.nextSession : null;
          return { social, week: next && socialWeekOf(fixtureSocials[social.id], next, email) };
        }),
      }));
    return response(200).json({ clubs, page: wholeList(clubs.length) });
  }),

  http.get("/players/{playerId}/challenges", ({ params, request, response }) => {
    if (!isFixturePlayer(params.playerId)) return response(404).empty();
    const challenges = challengesOf(emailOf(request) ?? "", params.playerId).filter(({ score }) => score?.status !== "Approved");
    return response(200).json({ challenges, page: wholeList(challenges.length) });
  }),

  http.get("/players/{playerId}/challenge-results", ({ params, request, response }) => {
    if (!isFixturePlayer(params.playerId)) return response(404).empty();
    const challenges = challengesOf(emailOf(request) ?? "", params.playerId).filter(({ score }) => score?.status === "Approved");
    return response(200).json({ challenges, page: wholeList(challenges.length) });
  }),

  http.get("/clubs/{clubId}/challenge-results", ({ params, response }) => {
    const results = fixtureChallenges
      .filter(({ clubId, kind, score }) => clubId === params.clubId && kind !== "Private" && score?.status === "Approved")
      .map(({ id, kind, date, players, scoreFormat, score }) => ({
        id,
        kind,
        date,
        side1: players.filter(({ side }) => side === 1).map(({ name }) => name),
        side2: players.filter(({ side }) => side === 2).map(({ name }) => name),
        scoreFormat,
        sets: score!.sets,
        winner: score!.winner,
        retired: score!.retired,
      }));
    return response(200).json({ results, page: wholeList(results.length) });
  }),

  http.get("/challenges/{challengeId}", ({ params, request, response }) => {
    const challenge = challengesOf(emailOf(request) ?? "").find(({ id }) => id === params.challengeId);
    return challenge ? response(200).json({ challenge, lastDay: FIXTURE_CHALLENGE_LAST_DAY }) : response(404).empty();
  }),

  http.get("/clubs/{clubId}/players/{playerId}/challenge-candidates", ({ params, query, response }) => {
    if (!isMember(params.playerId, params.clubId)) return response(404).empty();
    const q = (query.get("q") ?? "").trim().toLowerCase();
    const candidates = fixtureMembers[params.clubId].members
      .filter(({ playerId, name }) => playerId !== params.playerId && name.toLowerCase().includes(q))
      .map(({ playerId, name, level }) => ({ playerId, name, level }));
    return response(200).json({
      candidates,
      page: wholeList(candidates.length),
      today: FIXTURE_TODAY,
      lastDay: FIXTURE_CHALLENGE_LAST_DAY,
      canCount: true,
    });
  }),

  http.get("/coaching", ({ request, response }) => {
    const yours = playersOf(emailOf(request) ?? "").filter((player) => isMember(player.id, RIVERSIDE.id));
    const clubs =
      yours.length === 0 ? [] : [{ ...RIVERSIDE, sessions: memberCoaching(yours.map(({ id }) => id)), coaches: FIXTURE_COACHES }];
    return response(200).json({ clubs, page: wholeList(clubs.length) });
  }),

  http.get("/clubs/{clubId}/coaching", ({ params, response }) => {
    if (!isClub(params.clubId)) return response(404).empty();
    const here = params.clubId === RIVERSIDE.id;
    return response(200).json({ sessions: here ? fixtureCoaching : [], coaches: here ? FIXTURE_COACHES : [] });
  }),

  // The fixture's weeks have nobody Out, and its followers have all said.
  http.get("/clubs/{clubId}/coaching/sessions/{sessionId}/other-replies", ({ params, response }) => {
    const session = fixtureCoaching.find(({ id }) => id === params.sessionId);
    if (!session || params.clubId !== RIVERSIDE.id) return response(404).empty();
    const weeks = session.weeks.map(({ date }) => ({ date, outs: [], noReply: [] }));
    return response(200).json({ weeks: session.takesReplies ? weeks : [] });
  }),

  // One Social: who runs it named by their Player in the Club, emails only for its Club's managers.
  http.get("/socials/{socialId}", ({ request, params, response }) => {
    const social = fixtureSocials[params.socialId];
    if (!social) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const clubManager = roles.manages(social.clubId);
    return response(200).json({
      ...social,
      nextSession: nextWeekOf(social.id),
      managers: (SOCIAL_RUNNERS[social.id] ?? []).map((runner) => ({
        userId: FIXTURE_USER_IDS[runner],
        name: fixtureMembers[social.clubId].members.find((member) => member.email === runner)?.name ?? null,
        email: clubManager ? runner : null,
      })),
      yourRatings: playersOf(emailOf(request) ?? "").flatMap((player) => {
        const seen = roles.runsSocial(social) || social.showRatingsToMembers;
        const here = seen && social.id === FIXTURE_FRIDAY_SOCIAL_ID ? fixtureFridayRatings[player.id] : undefined;
        return here ? [{ playerId: player.id, name: player.name, ...here }] : [];
      }),
      yourFollows: playersOf(emailOf(request) ?? "")
        .filter((player) => player.clubs.some((club) => club.id === social.clubId) && !fixtureKeptOut[social.id]?.[player.id])
        .map(({ id, name }) => ({ playerId: id, name, following: true })),
      canManage: roles.runsSocial(social),
      runsClub: clubManager,
      // No two of the fixture's Socials have a court at the same time.
      courtClashes: [],
    });
  }),

  // Whom a Social could be given to: its Club's Social managers who don't run it yet, emails for its managers.
  http.get("/socials/{socialId}/addable-managers", ({ request, params, response }) => {
    const social = fixtureSocials[params.socialId];
    if (!social) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const club = fixtureMembers[social.clubId];
    const running = new Set((SOCIAL_RUNNERS[social.id] ?? []).map((runner) => FIXTURE_USER_IDS[runner]));
    const socialManagers = new Set(club.roles.filter((role) => role.role === "SocialManager").map((role) => role.userId));
    const managers = loginsOf(
      club.members.filter((member) => socialManagers.has(member.userId) && !running.has(member.userId)),
      roles.manages(social.clubId),
    );
    return response(200).json({ managers, page: wholeList(managers.length) });
  }),

  // Its invitations: the Club's members by name, each saying whether they're invited, emails for its managers.
  http.get("/socials/{socialId}/invitations", ({ request, params, response }) => {
    const social = fixtureSocials[params.socialId];
    if (!social) return response(404).empty();
    const emails = rolesOf(emailOf(request) ?? "").manages(social.clubId);
    const invited = new Set(fixtureInvitations[social.id] ?? []);
    const players = [...fixtureMembers[social.clubId].members]
      .sort((a, b) => a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId))
      .map(({ playerId, name, email }) => ({ playerId, name, email: emails ? email : null, invited: invited.has(playerId) }));
    return response(200).json({ players, page: wholeList(players.length) });
  }),

  // Its weeks: to come, soonest first, or past, the latest first; ten at a time unless asked.
  http.get("/socials/{socialId}/sessions", ({ params, query, response }) => {
    const social = fixtureSocials[params.socialId];
    if (!social) return response(404).empty();
    const past = query.get("past") === "true";
    const offset = Number(query.get("offset") ?? 0);
    const limit = Number(query.get("limit") ?? 10);
    const weeks = fixtureSocialWeeks(social.id);
    const chosen = past ? weeks.filter((week) => week.date < FIXTURE_TODAY).reverse() : weeks.filter((week) => week.date >= FIXTURE_TODAY);
    return response(200).json({ sessions: chosen.slice(offset, offset + limit), page: { total: chosen.length, offset, limit } });
  }),

  // One week: its list by name, each name's details only for those who run it.
  http.get("/socials/{socialId}/sessions/{date}", ({ request, params, response }) => {
    const social = fixtureSocials[params.socialId];
    if (!social) return response(404).empty();
    const week = fixtureSocialWeeks(social.id).find((candidate) => candidate.date === params.date);
    if (!week) return response(404).empty();
    return response(200).json(socialWeekOf(social, week, emailOf(request) ?? ""));
  }),

  // Whom a week's manager could add: the Club's members not In that week, by name, emails only for its managers.
  http.get("/socials/{socialId}/sessions/{date}/addable-players", ({ request, params, response }) => {
    const social = fixtureSocials[params.socialId];
    const roles = rolesOf(emailOf(request) ?? "");
    const week = social && fixtureSocialWeeks(social.id).find((candidate) => candidate.date === params.date);
    if (!week) return response(404).empty();
    const list = fixtureSocialLists[social.id]?.[week.date];
    const ins = new Set([...(list?.playing ?? []), ...(list?.waiting ?? [])].map((entry) => entry.playerId));
    const players = fixtureMembers[social.clubId].members
      .filter((member) => !ins.has(member.playerId))
      .map(({ playerId, name, email }) => ({ playerId, name, email: roles.manages(social.clubId) ? email : null }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return response(200).json({ players, page: wholeList(players.length) });
  }),

  // Nor has any Social's, and none is invitation-only. Its followers have all said.
  http.get("/socials/{socialId}/sessions/{date}/other-replies", ({ params, response }) => {
    const social = fixtureSocials[params.socialId];
    const week = social && fixtureSocialWeeks(social.id).find((candidate) => candidate.date === params.date);
    if (!week) return response(404).empty();
    return response(200).json({ outs: [], noReply: [] });
  }),

  // A League as whoever runs it sees it: emails of who else runs it only for its Club's managers.
  http.get("/leagues/{leagueId}", ({ request, params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    if (!league) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const clubManager = roles.manages(league.clubId);
    return response(200).json({
      ...league,
      managers: league.managers.map((manager) => ({ ...manager, email: clubManager ? manager.email : null })),
      runsClub: clubManager,
    });
  }),

  // Whom the caller could give a League to: any member for its Club's managers, with emails; its League managers
  // for its own, by name.
  http.get("/leagues/{leagueId}/addable-managers", ({ request, params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    if (!league) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const clubManager = roles.manages(league.clubId);
    const club = fixtureMembers[league.clubId];
    const running = new Set(league.managers.map((manager) => manager.userId));
    const leagueManagers = new Set(club.roles.filter((role) => role.role === "LeagueManager").map((role) => role.userId));
    const managers = loginsOf(
      club.members.filter((member) => !running.has(member.userId) && (clubManager || leagueManagers.has(member.userId))),
      clubManager,
    );
    return response(200).json({ managers, page: wholeList(managers.length) });
  }),

  // Who could be added: the Club's members who aren't in it, with emails only for its Club's managers.
  http.get("/leagues/{leagueId}/addable-players", ({ request, params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    if (!league) return response(404).empty();
    const roles = rolesOf(emailOf(request) ?? "");
    const inLeague = new Set(league.participants.map((p) => p.playerId));
    const players = fixtureMembers[league.clubId].members
      .filter((m) => !inLeague.has(m.playerId))
      .map(({ playerId, name, email }) => ({ playerId, name, email: roles.manages(league.clubId) ? email : null }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return response(200).json({ players, page: wholeList(players.length) });
  }),

  // Starting a League: what it would do, or, as the API's LeagueLadder.CannotStartAsync says it, that the League has
  // started or, as a Knockout, can't start yet. A fixture League that could start, with no proposal, is a gap in
  // fixture.ts.
  http.get("/leagues/{leagueId}/start", ({ params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    if (!league) return response(404).empty();
    if (league.stage) {
      return response(409).json({ type: "already-started", title: "This League has already started.", status: 409 }, problemJson);
    }
    if (league.structure !== "Divisional") {
      return response(409).json(
        {
          type: "knockout-not-yet",
          title: "A Knockout League can't start yet.",
          detail: "Starting a Knockout League, with its Bracket, is still to be built.",
          status: 409,
        },
        problemJson,
      );
    }
    const start = fixtureLeagueStarts[params.leagueId];
    if (!start) throw new Error(`fixture.ts has no start for League ${params.leagueId}`);
    return response(200).json(start);
  }),

  // The ladder: which of its Players are the caller's, and whether they run it.
  http.get("/leagues/{leagueId}/ladder", ({ request, params, response }) => {
    const league = fixtureLeaguePages[params.leagueId];
    if (!league) return response(404).empty();
    const email = emailOf(request) ?? "";
    const mine = playerIdsOf(email);
    const yourPlayerIds = league.participants.filter((p) => mine.has(p.playerId)).map((p) => p.playerId);
    const canManage = rolesOf(email).runs(league);
    const { structure, startDate, endDate, stageLength, stageRoll, scoreFormat, divisionSize, standingsMode, confirmScores } = league;
    const setup = { structure, startDate, endDate, stageLength, stageRoll, scoreFormat, divisionSize, standingsMode, confirmScores };
    const ladder = fixtureLadders[params.leagueId];
    if (!ladder) {
      return response(200).json({
        id: league.id,
        name: league.name,
        clubName: league.clubName,
        type: league.type,
        yourPlayerIds,
        managers: league.managers.map(({ name }) => ({ name })),
        canManage,
        stage: null,
        divisions: [],
        heldUp: false,
        awaiting: { unscoredGameIds: [], ties: [], partnersLeaving: [], queriedGameIds: [] },
        ended: false,
        setup,
      });
    }
    return response(200).json({ ...ladder, yourPlayerIds, canManage, setup });
  }),

  // Closing a Stage: what it would do, or, as the API's StageClose.AlreadyClosed says it, that its last Stage has
  // closed. A fixture League with an open Stage and no close is a gap in fixture.ts.
  http.get("/leagues/{leagueId}/close", ({ params, response }) => {
    if (!fixtureLeaguePages[params.leagueId]?.stage) return response(404).empty();
    if (STAGE_CLOSED[params.leagueId]) {
      return response(409).json(
        { type: "stage-closed", title: "This League's last Stage has closed: the League has ended.", status: 409 },
        problemJson,
      );
    }
    const close = fixtureCloses[params.leagueId];
    if (!close) throw new Error(`fixture.ts has no close for League ${params.leagueId}`);
    return response(200).json(close);
  }),

  // A Game, as the API's GetGame answers the caller.
  http.get("/games/{gameId}", ({ request, params, response }) => {
    const found = gameById(params.gameId);
    if (!found) return response(404).empty();
    const { league, ladder, division, game } = found;
    const email = emailOf(request) ?? "";
    const mine = playerIdsOf(email);
    const { subs, regulars, plays } = lineupOf(division, game);
    const sides = sidesOf(game).map((teams, index) => ({
      side: index + 1,
      teamId: teams[0],
      // Who plays: a sub in place of the regular they stand in for.
      players: plays[index],
      partnerTeamId: teams[1] ?? null,
      // As the API says it: a side whose Team, or in Foursomes either Player's, has withdrawn.
      withdrawn: teams.some((teamId) => division.competitors.some((c) => c.teamId === teamId && c.withdrawn)),
    }));
    const yourPlayerIds = sides
      .flatMap((side) => side.players)
      .filter((p) => mine.has(p.playerId))
      .map((p) => p.playerId);
    const yourRegularPlayerIds = regulars
      .flat()
      .filter((p) => mine.has(p.playerId))
      .map((p) => p.playerId);
    const canManage = rolesOf(email).runs(league);
    const recorded = fixtureGameScores[game.id];
    const score = recorded?.score ?? null;
    const closed = STAGE_CLOSED[league.id] ?? false;
    return response(200).json({
      id: game.id,
      leagueId: league.id,
      leagueName: league.name,
      clubName: league.clubName,
      type: league.type,
      scoreFormat: league.scoreFormat,
      stage: { ...ladder.stage!, closed },
      division: division.number,
      sides,
      substitutes: subs.map((sub) => ({
        side: sub.side,
        replacedPlayerId: sub.replaced.playerId,
        replaced: sub.replaced.name,
        substituteId: sub.substitute.playerId,
        substitute: sub.substitute.name,
      })),
      score,
      notPlayed: game.notPlayed,
      history: recorded?.history ?? [],
      yourPlayerIds,
      yourRegularPlayerIds,
      canManage,
      // As the API's GetGame: about the User, from the state this answer gives.
      operations: operationsOf(
        {
          scored: score !== null,
          notPlayed: game.notPlayed,
          stageClosed: closed,
          sideWithdrawn: sides.some((side) => side.withdrawn),
        },
        { playsInIt: yourPlayerIds.length > 0, runsLeague: canManage },
      ),
      substitutesAllowed: league.substitutesAllowed,
      // As the API: a regular names only for their own Side, and only while someone on it hasn't withdrawn.
      canNameSubstitutes:
        (regulars.some((side) => side.some((p) => mine.has(p.playerId)) && side.some((p) => !p.withdrawn)) ||
          (canManage && regulars.some((side) => side.some((p) => !p.withdrawn)))) &&
        league.substitutesAllowed &&
        !game.score &&
        !game.notPlayed &&
        !closed,
      managers: league.managers.map(({ name }) => ({ name })),
      timeZone: TIME_ZONE,
      today: FIXTURE_TODAY,
      // Arranging it: the days that suit everyone reach only its own Players, while its Stage is open, as the API's
      // GetGame sends them, scored or not played too; the Match screen offers arranging only while it's still to play.
      date: game.date ?? null,
      startTime: game.startTime ?? null,
      court: game.court ?? null,
      dateSetBy: fixtureDateSetBy[game.id] ?? null,
      availability: yourPlayerIds.length > 0 && !closed ? (fixtureGameAvailability[game.id] ?? { shared: [], notGiven: [] }) : null,
    });
  }),

  // Who could stand in: the Club's members not in the Game, while the Game can still have a sub.
  http.get("/games/{gameId}/players/{playerId}/substitute-candidates", ({ params, response }) =>
    substituteCandidates(params.gameId, params.playerId, response),
  ),
  http.get("/games/{gameId}/substitute-candidates", ({ params, response }) => substituteCandidates(params.gameId, undefined, response)),

  // An Admin's list of Users, in the fixture's order: searchable, by Club, with or without the members, paged.
  http.get("/users", ({ query, response }) => {
    const search = (query.get("q") ?? "").trim().toLowerCase();
    const clubId = query.get("clubId");
    const offset = Number(query.get("offset") ?? 0);
    const limit = Number(query.get("limit") ?? 50);
    const players = clubId ? [...fixtureMembers[clubId].members, ...fixtureMembers[clubId].asking] : [];
    const inClub = (user: Schemas["UserSummary"]): boolean =>
      !clubId || user.clubs.some((held) => held.clubId === clubId) || players.some((player) => player.email === user.email);
    const toLookAt = (user: Schemas["UserSummary"]): boolean =>
      !user.signedIn || user.admin || user.clubs.some((held) => held.role === "Manager");
    const matching = fixtureUsers
      .filter((user) => query.get("includeMembers") !== "false" || toLookAt(user))
      .filter((user) => inClub(user))
      .filter((user) => !search || user.email.includes(search) || user.players.some((p) => p.name.toLowerCase().includes(search)))
      .sort((a, b) => Number(b.email === search) - Number(a.email === search));
    return response(200).json({ users: matching.slice(offset, offset + limit), page: { total: matching.length, offset, limit } });
  }),

  // Not in the OpenAPI contract: the real API's liveness check, which web's /health asks.
  http.untyped.get("/health", () => HttpResponse.text("Healthy")),
];
