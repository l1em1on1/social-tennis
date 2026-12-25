"use server";

import { isDay } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import type { components } from "@/lib/api/schema";
import { LEAGUE_TYPES, type LeagueStructure, type LeagueType, type StageLengthUnit } from "@/lib/league";
import { windowOf } from "@/lib/times";
import { ids, refuse, write, writeForm, type Triage } from "@/lib/writes";
import type { Landing } from "@/lib/writes/core";
import { availabilityNotices } from "@/app/(app)/leagues/[leagueId]/availability/notices";
import { joinNotices } from "@/app/(app)/leagues/notices";
import { closeNotices } from "@/app/(app)/manage/leagues/[leagueId]/close/notices";
import {
  entryNotices,
  leagueNotices,
  managerNotices,
  moveNotices,
  stageNotices,
  subsNotices,
  teamNotices,
  withdrawalNotices,
} from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { startNotices } from "@/app/(app)/manage/leagues/[leagueId]/start/notices";
import { partnerNotices } from "@/components/partner-messages";
import { tieNotices } from "@/components/tie-mark-notices";

type Schemas = components["schemas"];

/** The League's Manager page, where its Manager's writes land. */
const leaguePage = (leagueId: string): string => `/manage/leagues/${leagueId}`;

/**
 * Someone who runs a League gives it to another to run beside them: a manager of its Club to anyone with a
 * player there, making them a League manager; its own managers to a League manager. A refusal goes back to the page by
 * its type: no player in the Club any more (`no-player-in-club`), or not a League manager (`not-a-league-manager`).
 * Otherwise back to the page without any message from before, as for a Social.
 */
export async function assignLeagueManager(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "userId");
  if (!path) return;
  const page = leaguePage(path.leagueId);
  await write((api) => api.PUT("/leagues/{leagueId}/managers/{userId}", { params: { path } }), {
    refused: managerNotices.at(page).on(409),
    // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
    lostRace: [403],
    land: page,
  });
}

/**
 * Someone who runs a League takes it from another who does. Its own managers can't take it from
 * themselves, and aren't offered it; a refusal (`self-removal`) says so all the same. Otherwise back to the page
 * without any message from before.
 */
export async function unassignLeagueManager(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "userId");
  if (!path) return;
  const page = leaguePage(path.leagueId);
  await write((api) => api.DELETE("/leagues/{leagueId}/managers/{userId}", { params: { path } }), {
    refused: managerNotices.at(page).on(409),
    lostRace: [403],
    land: page,
  });
}

/** The setup form's fields, as the API takes them. Null if a value isn't one the form offers. */
function leagueFromForm(formData: FormData): Schemas["CreateLeagueRequest"] | null {
  /** A field as it was typed; null for one that isn't on the form. */
  const text = (key: string): string | null => {
    const value = formData.get(key);
    return typeof value === "string" ? value : null;
  };
  const type = text("type");
  const structure = text("structure");
  const unit = text("stageUnit");
  const roll = text("stageRoll");
  const name = text("name");
  const startDate = text("startDate");
  const endDate = text("endDate");
  const count = Number(text("stageCount"));
  const gamesPerSet = Number(text("gamesPerSet"));
  const setsPerGame = Number(text("setsPerGame"));
  // Only a Divisional League of Teams has a Division size; the API refuses one otherwise.
  const divisionSize = structure === "Divisional" && type !== "Foursomes" && text("divisionSize") ? Number(text("divisionSize")) : null;
  // The same Leagues choose how their Standings rank; Foursomes always ranks by games won.
  const standingsMode =
    structure === "Divisional" && type !== "Foursomes" ? (text("standingsMode") === "BonusPoints" ? "BonusPoints" : "Standard") : null;
  if (
    name === null ||
    startDate === null ||
    endDate === null ||
    !LEAGUE_TYPES.some((option) => option.value === type) ||
    (structure !== "Divisional" && structure !== "Knockout") ||
    (unit !== "Weeks" && unit !== "Months") ||
    !Number.isInteger(count) ||
    (divisionSize !== null && !Number.isInteger(divisionSize))
  ) {
    return null;
  }
  return {
    name,
    type: type as LeagueType,
    structure: structure as LeagueStructure,
    startDate,
    endDate,
    stageLength: { count, unit: unit as StageLengthUnit },
    // Only a Divisional League rolls; the API refuses a roll mode on a Knockout one.
    stageRoll: structure === "Divisional" ? (roll === "Automatic" ? "Automatic" : "Manual") : null,
    scoreFormat: {
      gamesPerSet,
      setsPerGame,
      // The switch only exists for best of three; a stale value from a hidden one is dropped.
      matchTiebreakDecider: setsPerGame === 3 && formData.get("matchTiebreakDecider") === "on",
    },
    divisionSize,
    standingsMode,
    // Subs: the box is always on the form, so an unticked one, which sends nothing, means not allowed.
    substitutesAllowed: formData.get("substitutesAllowed") === "on",
  } as const;
}

/** A refusal comes back as the API's own messages, which the setup page shows next to the fields they name. */
export async function createLeague(_previous: CreateLeagueState, formData: FormData): Promise<CreateLeagueState> {
  const path = ids(formData, "clubId");
  const league = leagueFromForm(formData);
  if (!path || !league) {
    return { errors: { form: ["Some of the choices weren't ones this form offers. Reload and try again."] } };
  }
  // The whole app refreshes, Manage's list of Leagues with it, then the new League's page says it's ready.
  return writeForm((api) => api.POST("/clubs/{clubId}/leagues", { params: { path }, body: league }), {
    land: (created) => leagueNotices.at(leaguePage(created.id)).done("created"),
  });
}

/** The setup form's last refusal, by the API's field names ("structure", "scoreFormat.gamesPerSet"…). */
export interface CreateLeagueState {
  errors: Record<string, string[]>;
}

/**
 * A Player asks to join a League, alone or, in a doubles League, with the
 * partner picked by name. The Player comes from the form and is checked
 * against this login's, as for `askToJoinClub`; the partner is checked by the API.
 * A refusal about the partner, or one because the League has ended, goes back
 * to the Leagues page by its type; asked already, or already in, the refreshed
 * page shows.
 */
export async function askToJoinLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  const viewer = await getViewer();
  if (!path || !viewer.players.some(({ id }) => id === path.playerId)) {
    return;
  }
  const partner = formData.get("partnerId");
  const partnerId = isId(partner) ? partner : undefined;
  if (partner !== null && partner !== "" && !partnerId) {
    return;
  }

  const leagues = joinNotices.at("/leagues");
  await write(
    (api) =>
      api.POST("/leagues/{leagueId}/join-requests/{playerId}", {
        params: { path },
        body: { partnerId },
      }),
    {
      refused: [
        leagues.on(409),
        // A partner who has left the Club since the page loaded.
        ...(partnerId ? [leagues.on(404, "partner-gone")] : []),
      ],
    },
  );
}

/**
 * The Player who asked to join a League, or the partner they named, takes the
 * request back while it waits. The API checks that this login holds one
 * of them. A 409 means it's decided: the refreshed page shows that.
 */
export async function takeBackLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/join-requests/{playerId}", { params: { path } }));
}

/**
 * Where a Manager's decision on a Join Request, or a Player added or taken out, lands. A 409 goes back to the page: a
 * pair the partner keeps from being approved, or a Team on the ladder, by its type; any other is a race (another
 * Manager decided first, or the Player left the Club).
 */
const backFromEntry = (leagueId: string): Triage => ({
  refused: entryNotices.at(leaguePage(leagueId)).on(409, "conflict"),
});

/** A pair asking together comes in as a Team. */
export async function approveLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/approval", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

/** The Player who asked can't ask again, though they can be added. */
export async function rejectLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

/** A Manager adds a Club Player straight in, with no request to approve. */
export async function addLeagueParticipant(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

/** A Manager takes a Player out of a League before they play: before the start, or off its ladder after it. They may ask to join again. */
export async function removeLeagueParticipant(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

/**
 * A Player asks to leave a running League: their Team withdraws if a
 * Manager accepts. A 409 (asked already, already withdrawn, or no longer on
 * an open Stage's ladder) and a 404 need no message: the refreshed card shows
 * where things stand.
 */
export async function askToWithdraw(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.POST("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } }));
}

/** A Player takes back their waiting request to leave. One a Manager decided first is gone already, which the refreshed card shows. */
export async function cancelWithdrawal(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } }));
}

/**
 * A Manager accepts or declines a request to leave. `accept` must be
 * "true" or "false": a missing or mistyped one is dropped, never read as a
 * decline. A 409 goes back to the page by its type (another Manager decided
 * first, or the Stage has closed since).
 */
export async function decideWithdrawal(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "requestId");
  const decision = formData.get("accept");
  if (!path || (decision !== "true" && decision !== "false")) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/withdrawals/{requestId}", { params: { path }, body: { accept: decision === "true" } }),
    { refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409, "conflict") },
  );
}

/**
 * A Manager withdraws a Team straight away, with no request. A 409 goes back to the page by its type: the Team has
 * withdrawn already, or isn't on an open Stage's ladder any more.
 */
export async function withdrawTeam(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/teams/{teamId}/withdrawal", { params: { path } }), {
    refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409),
  });
}

/** Where a partner form goes back to: the League's Manager page, or its close screen. */
const partnerBack = (leagueId: string, returnTo: FormDataEntryValue | null): Landing<(typeof partnerNotices)["words"]> =>
  partnerNotices.at(returnTo === "close" ? `${leaguePage(leagueId)}/close` : leaguePage(leagueId));

/**
 * The League's Manager changes a doubles Team's partner: `when` is "now", with the new partner, who plays the Team's
 * Games still to play, or "close", when the Player leaving goes at the close and the Team plays on with subs until
 * then. A refusal goes back by the API's type, or the form's own.
 */
export async function changePartner(formData: FormData): Promise<void> {
  const league = ids(formData, "leagueId");
  if (!league) return;
  const back = partnerBack(league.leagueId, formData.get("returnTo"));
  const path = ids(formData, "leagueId", "teamId");
  const leaving = ids(formData, "leavingPlayerId");
  const when = formData.get("when");
  const invalid = back.on(400, "invalid");
  if (!path || !leaving || (when !== "now" && when !== "close")) refuse(invalid);
  // A 409 by its type, or "changed" for one the page has no words for.
  const refused = [invalid, back.on(409, "changed")];

  if (when === "close") {
    return write(
      (api) => api.PUT("/leagues/{leagueId}/teams/{teamId}/leaving", { params: { path }, body: { playerId: leaving.leavingPlayerId } }),
      { refused, land: back.done("leaving") },
    );
  }
  const partner = ids(formData, "newPlayerId");
  if (!partner) refuse(back.on(400, "pick"));
  await write(
    (api) =>
      api.PUT("/leagues/{leagueId}/teams/{teamId}/partner", {
        params: { path },
        body: { leavingPlayerId: leaving.leavingPlayerId, newPlayerId: partner.newPlayerId },
      }),
    { refused, land: back.done("swapped") },
  );
}

/**
 * The League's Manager takes back a partner leaving at the close: they stay after all. Nothing left to take back changes
 * nothing. One another manager settled meanwhile (`already-decided`: the Team withdrew, or the new partner is in) can't
 * be: the page comes back as it is now, saying so.
 */
export async function takeBackPartnerLeaving(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  const back = partnerBack(path.leagueId, formData.get("returnTo"));
  await write((api) => api.DELETE("/leagues/{leagueId}/teams/{teamId}/leaving", { params: { path } }), {
    refused: back.on(409, "changed"),
    refreshRefused: true,
    land: back.done("stays"),
  });
}

/**
 * A Manager makes a Team of two unpaired Players in a doubles League. A
 * Player already paired, or no longer in the League, comes back as a conflict;
 * the same Player twice, as a bad pairing.
 */
export async function pairTeam(formData: FormData): Promise<void> {
  const league = ids(formData, "leagueId");
  if (!league) return;
  const players = ids(formData, "firstPlayerId", "secondPlayerId");
  const teams = teamNotices.at(leaguePage(league.leagueId));
  const invalid = teams.on(400, "invalid");
  if (!players || players.firstPlayerId === players.secondPlayerId) refuse(invalid);
  await write((api) => api.POST("/leagues/{leagueId}/teams", { params: { path: league }, body: players }), {
    refused: [teams.on(409, "conflict"), invalid],
  });
}

/** A Manager breaks up a doubles Team: both Players stay in the League, unpaired. */
export async function unpairTeam(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/teams/{teamId}", { params: { path } }), {
    refused: teamNotices.at(leaguePage(path.leagueId)).on(409, "conflict"),
  });
}

/**
 * A Manager starts a Divisional League with the ladder they confirmed:
 * `ladder` in order, top first, its Division sizes, then who they
 * left out and who the start removes, as the Start screen showed them. If the
 * League changed since, the API refuses (`league-changed`) and the screen
 * reloads with the new proposal.
 */
export async function startLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId");
  if (!path) return;
  /** The ids a field was sent with, in the form's order: one hidden field for each Team or Player. */
  const listed = (field: string): string[] => formData.getAll(field).filter(isId);
  const page = leaguePage(path.leagueId);
  const start = startNotices.at(`${page}/start`);
  await write(
    (api) =>
      api.POST("/leagues/{leagueId}/start", {
        params: { path },
        body: {
          ladder: listed("ladder"),
          divisions: formData.getAll("divisions").map(Number).filter(Number.isInteger),
          leftOut: listed("leftOut"),
          removed: listed("removed"),
        },
      }),
    {
      // Another Manager started it, or another tab: the League's page shows it, without "started".
      alreadySo: ["already-started"],
      refused: [start.on(409), start.on(400, "invalid")],
      land: leagueNotices.at(page).done("started"),
    },
  );
}

/** A manager gives the League another name. */
export async function renameLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId");
  const name = formData.get("name");
  if (!path) return;
  const page = leaguePage(path.leagueId);
  const refused = leagueNotices.at(page).on(400, "name");
  if (typeof name !== "string") refuse(refused);
  // Players' League lists and the Manage page show the name too: the whole app refreshes, and the page comes back
  // without a refusal from before.
  await write((api) => api.PUT("/leagues/{leagueId}", { params: { path }, body: { name } }), { refused, land: page });
}

/**
 * A League's Manager allows subs, or stops new ones. Ones already named
 * still play. It changes at any time, even after the start.
 */
export async function setSubstitutesAllowed(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId");
  const allowed = formData.get("allowed");
  if (!path || (allowed !== "true" && allowed !== "false")) return;
  // Its Games' Match screens offer a sub, or stop: the whole app refreshes.
  await write((api) => api.PUT("/leagues/{leagueId}/substitutes", { params: { path }, body: { allowed: allowed === "true" } }), {
    land: subsNotices.at(leaguePage(path.leagueId)).done(allowed === "true" ? "on" : "off"),
  });
}

/** The close form's last refusal, by the API's field names ("nextStartDate"…); "form" is the form's own. */
export interface CloseStageState {
  errors: Record<string, string[]>;
}

/**
 * A Manager closes the current Stage as the close screen showed it:
 * each Division's final order, the waiting Teams they ticked, and the next
 * Stage's dates. Dates the API refuses come back to the form; a close that no
 * longer matches the League (a score changed, a Team went) reloads the screen
 * and says so.
 */
export async function closeStage(_previous: CloseStageState, formData: FormData): Promise<CloseStageState> {
  const leagueId = formData.get("leagueId");
  const divisions = formData.getAll("division").map((value) => (typeof value === "string" && value ? value.split(",") : []));
  const joining = formData.getAll("joining").filter(isId);
  // Who takes each withdrawn Team's place, as "withdrawnTeamId:replacementTeamId".
  const replacements = formData
    .getAll("replacement")
    .map((value) => (typeof value === "string" ? value.split(":") : []))
    .filter((pair): pair is [string, string] => pair.length === 2 && pair.every(isId))
    .map(([teamId, replacementTeamId]) => ({ teamId, replacementTeamId }));
  const start = formData.get("nextStartDate");
  const end = formData.get("nextEndDate");
  /** A date field's day; null for one left empty. */
  const date = (value: FormDataEntryValue | null): string | null =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  if (!isId(leagueId) || divisions.length === 0 || divisions.some((division) => division.length === 0 || !division.every(isId))) {
    return { errors: { form: ["Some of the values weren't ones this form offers. Reload and try again."] } };
  }

  const close = `${leaguePage(leagueId)}/close`;
  // When things moved, the reloaded screen keeps the dates typed: they don't depend on what changed.
  const dates = [date(start) && `start=${date(start)}`, date(end) && `end=${date(end)}`].filter(Boolean).join("&");
  return writeForm(
    (api) =>
      api.POST("/leagues/{leagueId}/close", {
        params: { path: { leagueId } },
        body: { divisions, joining, nextStartDate: date(start), nextEndDate: date(end), replacements },
      }),
    {
      // Its last Stage has closed, so it's over: the League's page shows how it stands, without "closed".
      alreadySo: ["stage-closed"],
      refused: [
        closeNotices.at(dates ? `${close}?${dates}` : close).on(409, ["standings-changed", "league-changed"]),
        // A doubles Team's partner leaves at this close: the Manager names the new one, takes it back, or withdraws.
        closeNotices.at(close).on(409, ["stage-queue-not-empty", "partner-leaving"]),
      ],
      land: stageNotices.at(leaguePage(leagueId)).done("closed"),
    },
  );
}

/**
 * A Manager moves a Team on the ladder to another Division mid-Stage.
 * The League's page says what happened, or why it couldn't.
 */
export async function moveTeam(formData: FormData): Promise<void> {
  const league = ids(formData, "leagueId");
  if (!league) return;
  const page = leaguePage(league.leagueId);
  const team = ids(formData, "teamId");
  const toDivision = Number(formData.get("toDivision"));
  const move = moveNotices.at(page);
  const invalid = move.on(400, "invalid");
  if (!team || !Number.isInteger(toDivision) || toDivision < 1) refuse(invalid);
  await write((api) => api.POST("/leagues/{leagueId}/moves", { params: { path: league }, body: { teamId: team.teamId, toDivision } }), {
    // A 409 by the API's type, or "changed" for one the card has no words for.
    refused: [invalid, move.on(409, "changed")],
    land: moveNotices.at(`${page}?team=${team.teamId}`).done("moved"),
  });
}

/**
 * A Foursomes Player says who goes up, or down, of the Players level on games
 * in their Division, as they settled it. The Player is the one
 * this login acts as, checked against the ones it holds; the API checks they
 * are in that Division. Back to where it was said: a Game, or the ladder.
 */
export async function markTie(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  const place = formData.get("place");
  const division = Number(formData.get("division"));
  if (!path || (place !== "Up" && place !== "Down") || !Number.isInteger(division)) return;
  const viewer = await getViewer();
  if (!viewer.players.some(({ id }) => id === path.playerId)) return;
  const game = ids(formData, "gameId");
  const back = game ? `/games/${game.gameId}` : `/leagues/${path.leagueId}`;
  const tie = tieNotices.at(back);
  const team = ids(formData, "teamId");
  if (!team) refuse(tie.on(400, "pick"));

  await write(
    (api) =>
      api.PUT("/leagues/{leagueId}/players/{playerId}/tie-marks", {
        params: { path: { leagueId: path.leagueId, playerId: path.playerId } },
        body: { division, place, teamId: team.teamId },
      }),
    {
      refused: [
        // Not one of those level there, or the one already going the other way.
        tie.on(400, "invalid"),
        // A Score changed the tie, or the Stage closed, since the page loaded: it shows how things stand now.
        tie.on(403, "changed"),
        tie.on(409, "changed"),
      ],
      // The page shows the tie as marked, and no notice from before.
      land: back,
    },
  );
}

/**
 * A Player saves the days they're free in their League's current Stage: every
 * day ticked, each at the default time for its weekday, any time, or its own
 * window, replacing the last ones. A day not ticked isn't free, whatever its
 * row in the list still says; a day ticked with no row (a new tick, without
 * script) takes its default. The Player is the one this login acts as, checked
 * against the ones it holds; the API checks again. A window without both
 * times, or ending before it starts, saves nothing.
 */
export async function saveAvailability(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === path.playerId)) return;
  const availability = availabilityNotices.at(`/leagues/${path.leagueId}/availability`);

  const days = [...new Set(formData.getAll("dates").filter(isDay))].map((date) => {
    const times = formData.get(`times-${date}`);
    if (times === "Window") {
      const window = windowOf(formData, `times-${date}`);
      return window === "invalid" ? ("invalid" as const) : { date, times: "Window" as const, ...window };
    }
    return { date, times: times === "AnyTime" ? ("AnyTime" as const) : ("Default" as const), from: null, to: null };
  });
  if (days.includes("invalid")) refuse(availability.on(400, "invalid"));

  await write(
    (api) =>
      api.PUT("/leagues/{leagueId}/players/{playerId}/availability", {
        params: { path },
        body: { days: days.flatMap((day) => (day === "invalid" ? [] : [day])) },
      }),
    {
      // 400: a day the Stage no longer takes; 404/409: the Stage closed meanwhile. The page shows how things stand.
      refused: [availability.on(400, "changed"), availability.on(404, "changed"), availability.on(409, "changed")],
      land: availability.done("saved"),
    },
  );
}
