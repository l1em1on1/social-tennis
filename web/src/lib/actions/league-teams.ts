"use server";

import { ids, refuse, write } from "@/lib/writes";
import { moveNotices, teamNotices } from "@/words/league-notices";
import { leaguePage } from "@/lib/league";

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
