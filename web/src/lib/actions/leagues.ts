"use server";

import { NOT_OFFERED } from "@/words/writes";
import type { components } from "@/lib/api/schema";
import { type LeagueStructure, type LeagueType, type StageLengthUnit } from "@/lib/league";
import { LEAGUE_TYPES } from "@/words/league-setup";
import { ids, refuse, write, writeForm } from "@/lib/writes";
import { leagueNotices, confirmScoresNotices, subsNotices } from "@/words/league-notices";
import { leaguePage } from "@/lib/league";

type Schemas = components["schemas"];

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
    return { errors: { form: [NOT_OFFERED.choices] } };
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
