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
  confirmScoresNotices,
  subsNotices,
  teamNotices,
  withdrawalNotices,
} from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { startNotices } from "@/app/(app)/manage/leagues/[leagueId]/start/notices";
import { partnerNotices } from "@/components/partner-messages";
import { tieNotices } from "@/components/tie-mark-notices";

type Schemas = components["schemas"];

const leaguePage = (leagueId: string): string => `/manage/leagues/${leagueId}`;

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

function leagueFromForm(formData: FormData): Schemas["CreateLeagueRequest"] | null {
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
    confirmScores: formData.get("confirmScores") === "on",
  } as const;
}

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
 * Asked already, or already in, needs no message: the refreshed page shows it.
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

/** A 409 means it's decided: the refreshed page shows that. */
export async function takeBackLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/join-requests/{playerId}", { params: { path } }));
}

/**
 * A 409 of a type the page has words for says why; any other is a race (another
 * Manager decided first, or the Player left the Club).
 */
const backFromEntry = (leagueId: string): Triage => ({
  refused: entryNotices.at(leaguePage(leagueId)).on(409, "conflict"),
});

export async function approveLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/approval", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

export async function rejectLeagueJoinRequest(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

export async function addLeagueParticipant(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

export async function removeLeagueParticipant(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

/**
 * A 409 or a 404 needs no message: the refreshed card shows where things stand.
 */
export async function askToWithdraw(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.POST("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } }));
}

/**
 * One a Manager decided first is gone already, which the refreshed card shows.
 */
export async function cancelWithdrawal(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } }));
}

/** A missing or mistyped `accept` is dropped, never read as a decline. */
export async function decideWithdrawal(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "requestId");
  const decision = formData.get("accept");
  if (!path || (decision !== "true" && decision !== "false")) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/withdrawals/{requestId}", { params: { path }, body: { accept: decision === "true" } }),
    { refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409, "conflict") },
  );
}

export async function withdrawTeam(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/teams/{teamId}/withdrawal", { params: { path } }), {
    refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409),
  });
}

const partnerBack = (leagueId: string, returnTo: FormDataEntryValue | null): Landing<(typeof partnerNotices)["words"]> =>
  partnerNotices.at(returnTo === "close" ? `${leaguePage(leagueId)}/close` : leaguePage(leagueId));

/**
 * `when` is "now", with the new partner, or "close", when the Player leaving
 * goes at the close and the Team plays on with subs until then.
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

/** Nothing left to take back changes nothing. */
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

export async function unpairTeam(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/teams/{teamId}", { params: { path } }), {
    refused: teamNotices.at(leaguePage(path.leagueId)).on(409, "conflict"),
  });
}

/**
 * The form sends the ladder as the Start screen showed it. If the League
 * changed since, the API refuses (`league-changed`) and the screen reloads with
 * the new proposal.
 */
export async function startLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId");
  if (!path) return;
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
 * Ones already named still play. It changes at any time, even after the start.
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

export async function setConfirmScores(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId");
  const confirm = formData.get("confirm");
  if (!path || (confirm !== "true" && confirm !== "false")) return;
  await write((api) => api.PUT("/leagues/{leagueId}/confirm-scores", { params: { path }, body: { confirm: confirm === "true" } }), {
    land: confirmScoresNotices.at(leaguePage(path.leagueId)).done(confirm === "true" ? "on" : "off"),
  });
}

/** The close form's last refusal, by the API's field names ("nextStartDate"…); "form" is the form's own. */
export interface CloseStageState {
  errors: Record<string, string[]>;
}

/**
 * Dates the API refuses come back to the form; a close that no longer matches
 * the League reloads the screen and says so.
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
 * Replaces every day saved before. A day not ticked isn't free, whatever its
 * row in the list still says; a day ticked with no row (a new tick, without
 * script) takes its default.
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
