import { randomBytes } from "node:crypto";
import { test, type Page } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { api, asAdmin, type Api } from "./api";
import { signInThroughApi, userIdOf } from "./auth";
import { inTheDatabase } from "./database";

/**
 * What a test starts from, arranged through the real API (ADR-0009): a test
 * clicks only through the behaviour it asserts.
 *
 * Each League is arranged as its own Manager, signed in through the API, so who
 * created it, who runs it and "recorded by a manager" are what the clicks would
 * have made. The suite's Admin does only what takes an Admin. Every call makes
 * its own League, Manager and Players (`fullyParallel`), and names them with a
 * suffix, since the database outlives a run.
 *
 * Real project only: the mock's world is fixed.
 */

type LeagueType = components["schemas"]["LeagueType"];
type Session = { token: string; expiresAt: string };

export interface Persona {
  email: string;
  /**
   * Plants the session cookie the verify page would have set, signing them in
   * through the API the first time; a second browser reuses that session.
   * `logIn` stays for tests about signing in.
   */
  signIn(page: Page): Promise<void>;
  /**
   * On the same session: for what they do meanwhile, off the screens the test
   * is on.
   */
  api(): Promise<Api>;
}

/** By the name asked for, with a suffix. */
export interface Player extends Persona {
  name: string;
  playerId: string;
}

interface Team {
  id: string;
  players: Player[];
  /** Null before the start, or if it was left out. */
  division: number | null;
  position: number | null;
  withdrawn: boolean;
}

interface Game {
  id: string;
  division: number;
  /**
   * As the ladder and the Match screen name them ("first v second"): a Side is
   * one Team, or in Foursomes two Teams of one, the higher Player first.
   */
  sides: [Team[], Team[]];
  /** A 6–0 win for the first Team, or not played. */
  settled: "recorded" | "not played" | null;
}

export interface League {
  id: string;
  name: string;
  manager: Persona;
  /** In the order `players` named them, whether in the League or not. */
  players: Player[];
  /**
   * Top of the ladder first once it has started; before, in the order they were
   * made.
   */
  teams: Team[];
  /** ISO dates. */
  starts: string;
  ends: string;
  managePage: string;
  startPage: string;
  closePage: string;
  ladderPage: string;
}

export interface StartedLeague extends League {
  stage: { starts: string; ends: string };
  /** Division 1's first. */
  games: Game[];
}

interface Common {
  /** The suite's unless said. */
  club?: string;
  /** Before its suffix. */
  name?: string;
  /** Mixed singles unless said, the setup form's default. */
  type?: LeagueType;
  /** Before their suffix, in the order they join the League. */
  players: string[];
}

export interface Unstarted extends Common {
  /**
   * How many of `players`, from the first, are in the League: all unless said.
   * The rest are in the Club only.
   */
  in?: number;
  /** How many of those not in asked to join and were turned down. */
  rejected?: number;
  /** How many of those not in nor turned down asked to join and are waiting. */
  asked?: number;
}

export interface Started extends Common {
  /** Top first: one Division of every Team placed, unless said. */
  divisions?: number[];
  /** How many Teams, from the last to join. */
  leftOut?: number;
  /**
   * Recorded from the first of `games`, marked not played from the last, so the
   * bottom Division's last Game can be one nobody will play while the top's
   * wait for a score. A Score is dated today, so recording needs a Stage under
   * way; marking not played has no date.
   */
  settled?: { recorded?: number; notPlayed?: number };
  /** How many Teams, from the bottom of the ladder. */
  withdrawn?: number;
  /**
   * "under way" (the default): it began on the first of last month, so a Score
   * can be dated today, and runs a year, so its deadline is far off. "to come":
   * the next December wholly ahead, every day of it still to come; on Greenwich
   * time, so a time there is the same in UTC.
   */
  stage?: "under way" | "to come";
}

export async function unstartedLeague(knobs: Unstarted): Promise<League> {
  const made = await arrange(knobs, "under way");
  const { players, rejected = 0, asked = 0 } = knobs;
  const joining = knobs.in ?? players.length;
  if (joining + rejected + asked > players.length) {
    throw new Error("unstartedLeague: more Players in, turned down or waiting than `players` names");
  }

  await addToLeague(made, made.players.slice(0, joining));
  const askers = made.players.slice(joining, joining + rejected + asked);
  for (const [index, player] of askers.entries()) {
    const request = { params: { path: { leagueId: made.id, playerId: player.playerId } } };
    await (await player.api()).POST("/leagues/{leagueId}/join-requests/{playerId}", { ...request, body: {} });
    if (index < rejected) await made.as.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", request);
  }
  return await readBack(made);
}

/**
 * Every Club Player in, as a Team of their own (singles, Foursomes) or paired
 * in order (doubles).
 */
export async function startedLeague(knobs: Started): Promise<StartedLeague> {
  // The API refuses a Score dated before its Stage's first day (GameScores.Check): say so before anything is made.
  if (knobs.stage === "to come" && (knobs.settled?.recorded ?? 0) > 0) {
    throw new Error('startedLeague: a Score is dated today, before a Stage "to come" starts. Record Games in a Stage "under way".');
  }
  const made = await arrange(knobs, knobs.stage ?? "under way");
  const leagueId = made.id;
  const path = { params: { path: { leagueId } } };
  const doubles = isDoubles(made.type);

  await addToLeague(made, made.players);
  if (doubles) await pair(made, made.players);

  // The Start screen's proposal, ordered as `players` named them, so a test knows who is above whom.
  const proposal = (await made.as.GET("/leagues/{leagueId}/start", path)).data!;
  const order = (playerId: string): number => made.players.findIndex((player) => player.playerId === playerId);
  const teams = proposal.competitors.map((competitor) => competitor.teamId);
  teams.sort((one, two) => order(firstPlayerOf(proposal, one)) - order(firstPlayerOf(proposal, two)));
  // Counted before the start, so a League that isn't the one asked for is never made: a count above the Teams
  // would make a negative start for splice and slice below, which count back from the end.
  const { leftOut: leaving = 0, withdrawn = 0 } = knobs;
  if (leaving > teams.length) throw new Error(`startedLeague: ${leaving} Teams to leave out, but ${teams.length} made`);
  if (withdrawn > teams.length - leaving) {
    throw new Error(`startedLeague: ${withdrawn} Teams to withdraw, but ${teams.length - leaving} placed`);
  }
  const leftOut = teams.splice(teams.length - leaving);
  await made.as.POST("/leagues/{leagueId}/start", {
    ...path,
    body: {
      ladder: teams,
      divisions: knobs.divisions ?? [teams.length],
      leftOut,
      removed: proposal.unpaired.map((player) => player.playerId),
    },
  });

  // The Games to settle, Division 1's first: recorded from the first, marked not played from the last.
  const { recorded = 0, notPlayed = 0 } = knobs.settled ?? {};
  const ladder = (await made.as.GET("/leagues/{leagueId}/ladder", path)).data!;
  const toSettle = ladder.divisions.flatMap((division) => division.games.map((game) => game.id));
  if (recorded + notPlayed > toSettle.length) {
    throw new Error(`startedLeague: ${recorded + notPlayed} Games to settle, but ${toSettle.length} made`);
  }
  for (const gameId of toSettle.slice(0, recorded)) {
    await made.as.POST("/games/{gameId}/score/record", {
      params: { path: { gameId } },
      body: { playedOn: today(), sets: [{ first: 6, second: 0, firstTiebreak: null, secondTiebreak: null }], retirementWinner: null },
    });
  }
  for (const gameId of toSettle.slice(toSettle.length - notPlayed)) {
    await made.as.PUT("/games/{gameId}/not-played", { params: { path: { gameId } } });
  }

  for (const teamId of teams.slice(teams.length - withdrawn)) {
    await made.as.PUT("/leagues/{leagueId}/teams/{teamId}/withdrawal", { params: { path: { leagueId, teamId } } });
  }

  const league = await readBack(made);
  const after = (await made.as.GET("/leagues/{leagueId}/ladder", path)).data!;
  const teamOf = (id: string): Team => league.teams.find((team) => team.id === id)!;
  const recordedIds = toSettle.slice(0, recorded);
  return {
    ...league,
    stage: { starts: after.stage!.startDate, ends: after.stage!.endDate },
    games: after.divisions.flatMap((division) =>
      division.games.map((game) => ({
        id: game.id,
        division: division.number,
        sides: [
          [game.firstTeamId, game.firstPartnerTeamId],
          [game.secondTeamId, game.secondPartnerTeamId],
        ].map((side) => side.flatMap((id) => (id ? [teamOf(id)] : []))) as [Team[], Team[]],
        settled: recordedIds.includes(game.id) ? ("recorded" as const) : game.notPlayed ? ("not played" as const) : null,
      })),
    ),
  };
}

/** No role and no Player. */
export async function user(email = fresh("user")): Promise<Persona> {
  return persona(email, await signInThroughApi(email));
}

export async function admin(): Promise<Persona> {
  const made = await user(fresh("admin"));
  await asAdmin().PUT("/users/{userId}/roles/{role}", { params: { path: { userId: await userIdOf(made.email), role: "Admin" } } });
  return made;
}

export async function clubManager(clubId = suiteClub()): Promise<Persona> {
  const made = await user(fresh("manager"));
  await asAdmin().PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId, userId: await userIdOf(made.email) } } });
  return made;
}

/**
 * Added by one of its managers by name and email: a User from then on, who
 * hasn't signed in. An `email` given is used as it is, whether or not they have
 * signed in.
 */
export async function clubPlayer(
  manager: Persona,
  base: string,
  email = fresh(base.split(" ")[0].toLowerCase()),
  clubId = suiteClub(),
): Promise<Player> {
  const added = (
    await (await manager.api()).POST("/clubs/{clubId}/players", { params: { path: { clubId } }, body: { name: named(base), email } })
  ).data!;
  return { name: added.name, playerId: added.playerId, ...persona(email) };
}

/** No route sets a Club's zone, so that is set straight in the database. */
export async function club(base: string, timeZone?: string): Promise<{ id: string; name: string }> {
  const { id, name } = (await asAdmin().POST("/clubs", { body: { name: named(base) } })).data!;
  if (timeZone && !(await inTheDatabase('UPDATE "Clubs" SET "TimeZone" = $2 WHERE "Id" = $1', [id, timeZone]))) {
    throw new Error(`club: Club ${id} not found to set its time zone`);
  }
  return { id, name };
}

/** As the app writes it: "31 Oct 2027". */
export const shortDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

interface Made {
  id: string;
  name: string;
  type: LeagueType;
  starts: string;
  ends: string;
  manager: Persona;
  as: Api;
  players: Player[];
}

async function arrange(knobs: Common, stage: "under way" | "to come"): Promise<Made> {
  const clubId = knobs.club ?? suiteClub();
  const manager = await clubManager(clubId);
  const as = await manager.api();
  const players: Player[] = [];
  for (const base of knobs.players) players.push(await clubPlayer(manager, base, undefined, clubId));

  const type = knobs.type ?? "SinglesMixed";
  const { starts, ends, stageMonths } = datesFor(stage);
  const created = (
    await as.POST("/clubs/{clubId}/leagues", {
      params: { path: { clubId } },
      body: {
        name: named(knobs.name ?? "League"),
        type,
        structure: "Divisional",
        startDate: starts,
        endDate: ends,
        stageLength: { count: stageMonths, unit: "Months" },
        stageRoll: "Manual",
        scoreFormat: { gamesPerSet: 6, setsPerGame: 1, matchTiebreakDecider: false },
      },
    })
  ).data!;
  return { id: created.id, name: created.name, type, starts, ends, manager, as, players };
}

/**
 * In turn, so they join in the order given: the Start screen proposes that
 * order.
 */
async function addToLeague(made: Made, players: Player[]): Promise<void> {
  for (const { playerId } of players) {
    await made.as.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path: { leagueId: made.id, playerId } } });
  }
}

async function pair(made: Made, players: Player[]): Promise<void> {
  for (let first = 0; first + 1 < players.length; first += 2) {
    await made.as.POST("/leagues/{leagueId}/teams", {
      params: { path: { leagueId: made.id } },
      body: { firstPlayerId: players[first].playerId, secondPlayerId: players[first + 1].playerId },
    });
  }
}

async function readBack(made: Made): Promise<League> {
  const league = (await made.as.GET("/leagues/{leagueId}", { params: { path: { leagueId: made.id } } })).data!;
  const { players } = made;
  const playerOf = (playerId: string): Player => players.find((player) => player.playerId === playerId)!;
  const placed = (position: number | null): number => (position === null ? Number.MAX_SAFE_INTEGER : position);
  return {
    id: made.id,
    name: made.name,
    manager: made.manager,
    players,
    teams: [...league.teams]
      .sort((one, two) => placed(one.position) - placed(two.position))
      .map((team) => ({
        id: team.id,
        players: team.playerIds.map(playerOf),
        division: team.division,
        position: team.position,
        withdrawn: team.withdrawn,
      })),
    starts: made.starts,
    ends: made.ends,
    managePage: `/manage/leagues/${made.id}`,
    startPage: `/manage/leagues/${made.id}/start`,
    closePage: `/manage/leagues/${made.id}/close`,
    ladderPage: `/leagues/${made.id}`,
  };
}

/**
 * Signed in through the API when first asked to, unless there's a session
 * already.
 */
function persona(email: string, session?: Session): Persona {
  let signedIn: Promise<Session> | undefined = session && Promise.resolve(session);
  const sessionOf = (): Promise<Session> => (signedIn ??= signInThroughApi(email));
  return {
    email,
    api: async () => api((await sessionOf()).token),
    async signIn(page: Page) {
      const { token, expiresAt } = await sessionOf();
      // As the verify page sets it (cookieOptions in src/lib/session.ts). The stack is plain http, so no `__Host-`.
      await page
        .context()
        .addCookies([
          { name: "st_session", value: token, url: appUrl(), httpOnly: true, sameSite: "Lax", expires: Date.parse(expiresAt) / 1000 },
        ]);
    },
  };
}

export const suiteClub = (): string => process.env.E2E_CLUB_ID!;

const appUrl = (): string => test.info().project.use.baseURL ?? process.env.E2E_REAL_URL ?? "http://web-e2e:3000";

const isDoubles = (type: LeagueType): boolean => type.startsWith("Doubles");

function firstPlayerOf(proposal: { competitors: { teamId: string; players: { playerId: string }[] }[] }, teamId: string): string {
  return proposal.competitors.find((competitor) => competitor.teamId === teamId)!.players[0].playerId;
}

const suffix = (): string => randomBytes(4).toString("hex");
/** No other test or retry shares it. */
const fresh = (local: string): string => `${local}+${suffix()}@example.com`;
/**
 * No other test or retry shares it: the Manage page lists the whole Club, and
 * the database outlives a run.
 */
const named = (base: string): string => `${base} ${randomBytes(3).toString("hex")}`;

const iso = (date: Date): string => date.toISOString().slice(0, 10);
/** In UTC: never after the Club's today, as London is UTC or an hour ahead. */
export const today = (): string => iso(new Date());

/**
 * Worked out from today: a fixed date would let a Stage's deadline pass one
 * day, and the ladder would show it held up.
 */
export function datesFor(stage: "under way" | "to come"): { starts: string; ends: string; stageMonths: number } {
  const now = new Date();
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  if (stage === "to come") {
    const december = month === 11 ? year + 1 : year;
    return { starts: `${december}-12-01`, ends: `${december}-12-31`, stageMonths: 1 };
  }
  return {
    starts: iso(new Date(Date.UTC(year, month - 1, 1))),
    ends: iso(new Date(Date.UTC(year + 4, month - 1, 0))),
    stageMonths: 12,
  };
}
