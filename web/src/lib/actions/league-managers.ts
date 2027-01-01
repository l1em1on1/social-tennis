"use server";

import { ids, write } from "@/lib/writes";
import { managerNotices } from "@/words/league-notices";
import { leaguePage } from "@/lib/league";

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
