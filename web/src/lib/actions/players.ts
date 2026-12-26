"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiWithSession } from "@/lib/api/server";
import { isJoinCode, joinPath, type NameFormPage } from "@/lib/join";
import { ACTING_PLAYER_COOKIE, LAST_CLUB_COOKIE, cookieOptions, sessionCookie } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { WEEKDAYS, windowOf } from "@/lib/times";
import { ids, refuse, write } from "@/lib/writes";
import { welcomeNotices } from "@/app/(app)/notices";
import { weekNotices } from "@/app/(app)/profiles/[playerId]/default-times/notices";
import { playerNotices } from "@/app/(app)/profiles/notices";

/** An id the User doesn't hold is ignored, not stored. */
export async function switchActingPlayer(formData: FormData): Promise<void> {
  const playerId = formData.get("playerId");
  const viewer = await getViewer();
  if (typeof playerId !== "string" || !viewer.players.some((player) => player.id === playerId)) {
    return;
  }

  (await cookies()).set(ACTING_PLAYER_COOKIE, playerId, cookieOptions());
}

export async function logout(): Promise<void> {
  const api = await apiWithSession();
  // Revoke server-side first — the credential dies even if a cookie copy
  // survives somewhere — then drop the cookies.
  await api.DELETE("/auth/sessions/current");
  const jar = await cookies();
  // With the attributes they were set with: see cookieOptions.
  jar.delete({ name: sessionCookie(), ...cookieOptions() });
  jar.delete({ name: ACTING_PLAYER_COOKIE, ...cookieOptions() });
  jar.delete(LAST_CLUB_COOKIE);
  redirect("/login");
}

function nameFormPage(formData: FormData): NameFormPage {
  const from = formData.get("from");
  if (from === "/profiles") return "/profiles";
  const code = typeof from === "string" ? /^\/join\/(.+)$/.exec(from)?.[1] : undefined;
  return isJoinCode(code) ? joinPath(code) : "/";
}

/**
 * Null if the value isn't one a form offers. Level isn't the holder's: a Club
 * manager gives it, so a form here never sends one.
 */
function playerDetails(formData: FormData): { gender: "Male" | "Female" | null } | null {
  const gender = formData.get("gender") ?? "";
  if (gender !== "" && gender !== "Male" && gender !== "Female") {
    return null;
  }
  return { gender: gender === "" ? null : gender };
}

export async function createPlayer(formData: FormData): Promise<void> {
  const page = nameFormPage(formData);
  const name = formData.get("name");
  const details = playerDetails(formData);
  // Profiles, or the welcome card on Home and a join link's page, each with its own words.
  const back = page === "/profiles" ? playerNotices.at(page) : welcomeNotices.at(page);
  const refused = back.on(400, "name");
  if (typeof name !== "string" || !details) refuse(refused);

  // The header's "Playing as" lives in the layout, so every page is stale: the whole app refreshes, and the page
  // comes back without a refusal from before.
  await write((api) => api.POST("/players", { body: { name, ...details } }), {
    // The login already holds as many Players as one may add.
    refused: [refused, back.on(409)],
    land: page,
  });
}

/** The API replaces both, so the form sends both. */
export async function updatePlayer(formData: FormData): Promise<void> {
  const path = ids(formData, "playerId");
  const name = formData.get("name");
  const details = playerDetails(formData);
  const refused = playerNotices.at("/profiles").on(400, "name");
  if (!path || typeof name !== "string" || !details) refuse(refused);

  await write((api) => api.PUT("/players/{playerId}", { params: { path }, body: { name, ...details } }), {
    refused,
    land: "/profiles",
  });
}

/**
 * The Player comes from the form, not the Acting Player cookie: the page may
 * have been rendered for a Player since switched away from in another tab, and
 * the request must be for the one the person saw.
 */
export async function askToJoinClub(formData: FormData): Promise<void> {
  const code = formData.get("code");
  const player = ids(formData, "playerId");
  const viewer = await getViewer();
  if (!isJoinCode(code) || !player || !viewer.players.some(({ id }) => id === player.playerId)) {
    return;
  }

  await write((api) => api.PUT("/join-links/members/{playerId}", { params: { path: player }, body: { code } }));
}

export async function leaveClub(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  const viewer = await getViewer();
  if (!path || !viewer.players.some((player) => player.id === path.playerId)) {
    return;
  }
  await write((api) => api.DELETE("/players/{playerId}/clubs/{clubId}", { params: { path } }));
}

export async function saveDefaultTimes(formData: FormData): Promise<void> {
  const path = ids(formData, "playerId");
  if (!path) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === path.playerId)) return;
  const league = ids(formData, "leagueId");
  const week = weekNotices.at(`/profiles/${path.playerId}/default-times${league ? `?league=${league.leagueId}` : ""}`);

  const days = WEEKDAYS.flatMap((weekday) => {
    if (formData.get(`default-${weekday}`) !== "Window") return [];
    const window = windowOf(formData, `default-${weekday}`);
    return [window === "invalid" ? ("invalid" as const) : { weekday, ...window }];
  });
  if (days.includes("invalid")) refuse(week.on(400, "invalid"));

  await write(
    (api) =>
      api.PUT("/players/{playerId}/default-times", {
        params: { path },
        body: { days: days.flatMap((day) => (day === "invalid" ? [] : [day])) },
      }),
    { land: week.done("saved") },
  );
}
