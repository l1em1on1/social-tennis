import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiWithSession } from "@/lib/api/server";
import { ACTING_PLAYER_COOKIE } from "@/lib/session";
import { signInPath } from "@/lib/sign-in";
import type { Viewer } from "./types";

export type { PlayerGender, PlayerSummary, Viewer } from "./types";

/**
 * proxy.ts only checks that a session cookie exists; this is the real validity
 * check. A revoked or expired session gets a 401 and lands back on /login.
 *
 * In React `cache`, so the layout and the page share its two calls. What it
 * says of Admins and managers decides what the shell shows; the API checks
 * again on every call.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const api = await apiWithSession();
  const [{ data: me, response }, { data: playerList, response: playersResponse }] = await Promise.all([
    api.GET("/auth/me"),
    api.GET("/players"),
  ]);
  if (response.status === 401 || playersResponse.status === 401) {
    redirect(await signInPath());
  }
  if (!me) {
    throw new Error(`GET /auth/me failed with ${response.status}`);
  }
  if (!playerList) {
    throw new Error(`GET /players failed with ${playersResponse.status}`);
  }

  // Oldest first, so with no choice made the User acts as the first Player they added.
  const { players } = playerList;
  const chosen = (await cookies()).get(ACTING_PLAYER_COOKIE)?.value;
  const actingPlayer = players.find((player) => player.id === chosen) ?? players[0] ?? null;

  // The API's `manages` is about Leagues; Manage has Socials and coaching too, so a manager of either alone sees it.
  return {
    userId: me.userId,
    email: me.email,
    admin: me.admin,
    manages: me.manages || me.managesSocials || me.managesCoaching,
    managesClub: me.managesClub,
    players,
    actingPlayer,
  };
});

/** Whether the Player is one of the User's own. The API checks too. */
export async function holdsPlayer(playerId: string): Promise<boolean> {
  const { players } = await getViewer();
  return players.some(({ id }) => id === playerId);
}
