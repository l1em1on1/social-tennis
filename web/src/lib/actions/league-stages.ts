"use server";

import { NOT_OFFERED } from "@/words/writes";
import { isId } from "@/lib/ids";
import { holdsPlayer } from "@/lib/viewer";
import { ids, refuse, write, writeForm } from "@/lib/writes";
import { closeNotices } from "@/words/stage-close";
import { leagueNotices, stageNotices } from "@/words/league-notices";
import { startNotices } from "@/words/league-start";
import { tieNotices } from "@/words/tie-mark";
import { leaguePage } from "@/lib/league";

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
    return { errors: { form: [NOT_OFFERED.values] } };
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

export async function markTie(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  const place = formData.get("place");
  const division = Number(formData.get("division"));
  if (!path || (place !== "Up" && place !== "Down") || !Number.isInteger(division)) return;
  if (!(await holdsPlayer(path.playerId))) return;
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
