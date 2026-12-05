import { randomBytes } from "node:crypto";
import { test, type Page } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { api, asAdmin, type Api } from "./api";
import { signInThroughApi } from "./auth";

/**
 * A League in a known state, asked for by name and arranged through the real API (#291, ADR-0014): a test clicks only
 * through the behaviour it asserts. Two states, each with a few knobs:
 *
 * - `unstartedLeague`: its Type, its Club Players, and who of them is in (unpaired, paired, or turned down).
 * - `startedLeague`: Division sizes, who was left out, Games already settled, and Teams withdrawn.
 *
 * Each is arranged as the League's own Manager, a manager of the suite's Club signed in through the API, so who created
 * the League, who runs it and "recorded by a manager" are what the clicks would have made. The suite's Admin only
 * grants that role. Every call makes its own League, Manager and Players (`fullyParallel`), and names them with a
 * suffix, since the database outlives a run.
 *
 * Real project only: the mock's world is fixed (#234).
 */

type LeagueType = components["schemas"]["LeagueType"];
type Session = { token: string; expiresAt: string };

/** Someone the module made, whom a test can become. */
export interface Persona {
  email: string;
  /**
   * Signs them in on the page's browser: from the next page it opens, the app sees them. It plants the session cookie
   * the verify page would have set (`st_session`, holding an API session, `src/lib/session.ts`), signing them in
   * through the API the first time; a second browser reuses that session. `logIn` stays for tests about signing in.
   */
  signIn(page: Page): Promise<void>;
}

/** One of the League's Club Players, as `players` named them, with the suffix. */
export interface Player extends Persona {
  name: string;
  playerId: string;
}

export interface Team {
  id: string;
  players: Player[];
  /** Where it was placed at the start: none before it, or if it was left out. */
  division: number | null;
  position: number | null;
  withdrawn: boolean;
}

export interface Game {
  id: string;
  division: number;
  /**
   * Its two Sides, first then second, as the ladder and the Match screen name them ("first v second"): a Side is one
   * Team, or in Foursomes two Teams of one, the higher Player first.
   */
  sides: [Team[], Team[]];
  /** How the Manager settled it: a 6–0 win for the first Team, or not played. */
  settled: "recorded" | "not played" | null;
}

export interface League {
  id: string;
  name: string;
  manager: Persona;
  /** Every Club Player made for it, in the order `players` named them, whether in the League or not. */
  players: Player[];
  /** Its Teams, top of the ladder first once it has started; before, in the order they were made. */
  teams: Team[];
  /** Its first and last days, as the API stores them (ISO dates). */
  starts: string;
  ends: string;
  managePage: string;
  startPage: string;
  closePage: string;
  ladderPage: string;
}

export interface StartedLeague extends League {
  /** Stage 1, as the API worked it out from the League's dates. */
  stage: { starts: string; ends: string };
  /** Every Game of Stage 1, Division 1's first. */
  games: Game[];
}

interface Common {
  /** The League's name, before its suffix. */
  name?: string;
  /** Its Type: Mixed singles unless said, the setup form's default. */
  type?: LeagueType;
  /** The Club Players made for it, by name before their suffix, in the order they join the League. */
  players: string[];
}

export interface Unstarted extends Common {
  /** How many of `players`, from the first, are in the League: all unless said. The rest are in the Club only. */
  in?: number;
  /** A doubles League: how many Teams of two are paired, from the first Player in. */
  paired?: number;
  /** How many of those not in asked to join, each by themselves, and were turned down. */
  rejected?: number;
}

export interface Started extends Common {
  /** Division sizes, top first: one Division of every Team placed, unless said. */
  divisions?: number[];
  /** How many Teams, from the last to join, are left out at the start. */
  leftOut?: number;
  /**
   * How many Games the Manager settles, in `games`' order: those recorded from the first, those marked not played from
   * the last, so the bottom Division's last Game can be one nobody will play while the top's wait for a score. A Score
   * is dated today, so recording needs a Stage under way; marking not played has no date.
   */
  settled?: { recorded?: number; notPlayed?: number };
  /** How many Teams, from the bottom of the ladder, the Manager withdraws. */
  withdrawn?: number;
  /**
   * When Stage 1 is. "under way" (the default): the League began on the first of last month, so a Score can be dated
   * today, and its Stage runs a year, so its deadline is far off. "to come": the next December wholly ahead, a Stage
   * of one month, every day of it still to come; on Greenwich time, so a time there is the same in UTC.
   */
  stage?: "under way" | "to come";
}

/** A League not yet started, with its Club Players, some or all of them in it. */
export async function unstartedLeague(knobs: Unstarted): Promise<League> {
  const made = await arrange(knobs, "under way");
  const { players, paired = 0, rejected = 0 } = knobs;
  const joining = knobs.in ?? players.length;
  if (joining + rejected > players.length) throw new Error("unstartedLeague: more Players in or turned down than `players` names");

  await addToLeague(made, made.players.slice(0, joining));
  await pair(made, made.players.slice(0, paired * 2));
  for (const player of made.players.slice(joining, joining + rejected)) {
    const asked = { params: { path: { leagueId: made.id, playerId: player.playerId } } };
    await api((await player.session()).token).POST("/leagues/{leagueId}/join-requests", { ...asked, body: { playerId: player.playerId } });
    await made.as.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", asked);
  }
  return await readBack(made);
}

/** A started League: every Club Player in, as a Team of their own (singles, Foursomes) or paired in order (doubles). */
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
  const order = (playerId: string) => made.players.findIndex((player) => player.playerId === playerId);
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
  const teamOf = (id: string) => league.teams.find((team) => team.id === id)!;
  const recordedIds = toSettle.slice(0, recorded);
  return {
    ...league,
    stage: { starts: after.stage!.startDate, ends: after.stage!.endDate },
    games: after.divisions.flatMap((division) =>
      division.games.map((game) => ({
        id: game.id,
        division: Number(division.number),
        sides: [
          [game.firstTeamId, game.firstPartnerTeamId],
          [game.secondTeamId, game.secondPartnerTeamId],
        ].map((side) => side.flatMap((id) => (id ? [teamOf(id)] : []))) as [Team[], Team[]],
        settled: recordedIds.includes(game.id) ? ("recorded" as const) : game.notPlayed ? ("not played" as const) : null,
      })),
    ),
  };
}

/** A day as the app writes it: "31 Oct 2027". */
export const shortDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ---- How it's arranged

interface Made {
  id: string;
  name: string;
  type: LeagueType;
  starts: string;
  ends: string;
  manager: Persona;
  /** The API as the League's Manager. */
  as: Api;
  players: (Player & { session(): Promise<Session> })[];
}

/** The Manager, signed in and made a manager of the suite's Club; the Club Players they add; and the League they create. */
async function arrange(knobs: Common, stage: "under way" | "to come"): Promise<Made> {
  const email = `manager+${suffix()}@example.com`;
  const session = await signInThroughApi(email);
  const as = api(session.token);
  const { userId } = (await as.GET("/auth/me")).data!;
  const clubId = process.env.E2E_CLUB_ID!;
  await asAdmin().PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId, userId } } });

  const players = [];
  for (const base of knobs.players) {
    const playerEmail = `${base.split(" ")[0].toLowerCase()}+${suffix()}@example.com`;
    const added = (
      await as.POST("/clubs/{clubId}/players", { params: { path: { clubId } }, body: { name: named(base), email: playerEmail } })
    ).data!;
    players.push({ name: added.name, playerId: added.playerId, ...persona(playerEmail) });
  }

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
  return { id: created.id, name: created.name, type, starts, ends, manager: persona(email, session), as, players };
}

/** Each in turn, so they join in the order given: the Start screen proposes that order. */
async function addToLeague(made: Made, players: Player[]) {
  for (const { playerId } of players) {
    await made.as.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path: { leagueId: made.id, playerId } } });
  }
}

/** Pairs them two by two, in order. */
async function pair(made: Made, players: Player[]) {
  for (let first = 0; first + 1 < players.length; first += 2) {
    await made.as.POST("/leagues/{leagueId}/teams", {
      params: { path: { leagueId: made.id } },
      body: { firstPlayerId: players[first].playerId, secondPlayerId: players[first + 1].playerId },
    });
  }
}

/** The League as the API has it now: its Teams, top of the ladder first once placed. */
async function readBack(made: Made): Promise<League> {
  const league = (await made.as.GET("/leagues/{leagueId}", { params: { path: { leagueId: made.id } } })).data!;
  const players: Player[] = made.players.map(({ name, playerId, email, signIn }) => ({ name, playerId, email, signIn }));
  const playerOf = (playerId: string) => players.find((player) => player.playerId === playerId)!;
  const placed = (position: number | string | null) => (position === null ? Number.MAX_SAFE_INTEGER : Number(position));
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
        division: team.division === null ? null : Number(team.division),
        position: team.position === null ? null : Number(team.position),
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

/** Someone who signs in through the API when first asked to, or has already (the Manager). */
function persona(email: string, session?: Session): Persona & { session(): Promise<Session> } {
  let signedIn: Promise<Session> | undefined = session && Promise.resolve(session);
  const sessionOf = () => (signedIn ??= signInThroughApi(email));
  return {
    email,
    session: sessionOf,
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

const appUrl = () => test.info().project.use.baseURL ?? process.env.E2E_REAL_URL ?? "http://web-e2e:3000";

const isDoubles = (type: LeagueType) => type.startsWith("Doubles");

function firstPlayerOf(proposal: { competitors: { teamId: string; players: { playerId: string }[] }[] }, teamId: string) {
  return proposal.competitors.find((competitor) => competitor.teamId === teamId)!.players[0].playerId;
}

const suffix = () => randomBytes(4).toString("hex");
/** A name no other test or retry shares: the Manage page lists the whole Club, and the database outlives a run. */
const named = (base: string) => `${base} ${randomBytes(3).toString("hex")}`;

const iso = (date: Date) => date.toISOString().slice(0, 10);
/** Today in UTC: never after the Club's today, as London is UTC or an hour ahead. */
const today = () => iso(new Date());

function datesFor(stage: "under way" | "to come") {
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
