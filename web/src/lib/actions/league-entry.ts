"use server";

import { isId } from "@/lib/ids";
import { holdsPlayer } from "@/lib/viewer";
import { ids, write, type Triage } from "@/lib/writes";
import { joinNotices } from "@/words/leagues";
import { entryNotices } from "@/words/league-notices";
import { leaguePage } from "@/lib/league";

/**
 * Asked already, or already in, needs no message: the refreshed page shows it.
 */
export async function askToJoinLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "leagueId", "playerId");
  if (!path || !(await holdsPlayer(path.playerId))) {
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
