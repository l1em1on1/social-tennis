"use server";

import { ids, refuse, write } from "@/lib/writes";
import type { Landing } from "@/lib/writes/core";
import { withdrawalNotices } from "@/words/league-notices";
import { partnerNotices } from "@/words/league-partners";
import { leaguePage } from "@/lib/league";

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
