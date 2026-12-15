"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminHref } from "@/lib/admin-href";
import { apiWithSession } from "@/lib/api/server";
import { clubHref, membersHref, membersView } from "@/lib/club";
import { isDay } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { isJoinCode, joinPath, type NameFormPage } from "@/lib/join";
import { ACTING_PLAYER_COOKIE, LAST_CLUB_COOKIE, cookieOptions, sessionCookie } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { COURT_NUMBERS, COURT_SURFACES } from "@/lib/social";
import { WEEKDAYS, windowOf } from "@/lib/times";
import { ids, refuse, write, type Triage } from "@/lib/writes";
import { welcomeNotices } from "@/app/(app)/notices";
import { clubNotices, removalNotices, roleNotices } from "@/app/(app)/admin/notices";
import { levelNotices } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
import { addNotices, closureNotices, courtNotices } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { weekNotices } from "@/app/(app)/profiles/[playerId]/default-times/notices";
import { playerNotices } from "@/app/(app)/profiles/notices";

/**
 * Act as another of the User's Players. The id is checked against the Players
 * the User actually holds — a forged form value is ignored, not stored.
 */
export async function switchActingPlayer(formData: FormData) {
  const playerId = formData.get("playerId");
  const viewer = await getViewer();
  if (typeof playerId !== "string" || !viewer.players.some((player) => player.id === playerId)) {
    return;
  }

  (await cookies()).set(ACTING_PLAYER_COOKIE, playerId, cookieOptions());
}

export async function logout() {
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

/** Where a form sits, so its action can send a refusal back to the same page. */
function nameFormPage(formData: FormData): NameFormPage {
  const from = formData.get("from");
  if (from === "/profiles") return "/profiles";
  const code = typeof from === "string" ? /^\/join\/(.+)$/.exec(from)?.[1] : undefined;
  return isJoinCode(code) ? joinPath(code) : "/";
}

/**
 * Gender as a form sends it: absent or "" is unset. Null if the value isn't one a form offers. Level isn't the
 * holder's: a Club manager gives it, so a form here never sends one.
 */
function playerDetails(formData: FormData): { gender: "Male" | "Female" | null } | null {
  const gender = formData.get("gender") ?? "";
  if (gender !== "" && gender !== "Male" && gender !== "Female") {
    return null;
  }
  return { gender: gender === "" ? null : gender };
}

/**
 * Add a Player to this login. The first one becomes the Acting Player by being
 * the only one; later ones don't take over.
 */
export async function createPlayer(formData: FormData) {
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

/**
 * Change the Name and Gender of a Player this login holds. The API replaces
 * both, so the form sends both. Its Level is a Club manager's to give.
 */
export async function updatePlayer(formData: FormData) {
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
 * One of this login's Players asks to join a Club through its join link
 * (ADR-0032). A Manager approves it, unless the User's email was pre-approved
 * or the User is in the Club already: then they're in at once. Pressing twice
 * asks once: the API's PUT is idempotent.
 *
 * The Player comes from the form, not the Acting Player cookie: the page may
 * have been rendered for a Player since switched away from in another tab, and
 * the request must be for the one the person saw. It is checked against the
 * Players this login holds, as `switchActingPlayer` does.
 */
export async function askToJoinClub(formData: FormData) {
  const code = formData.get("code");
  const player = ids(formData, "playerId");
  const viewer = await getViewer();
  if (!isJoinCode(code) || !player || !viewer.players.some(({ id }) => id === player.playerId)) {
    return;
  }

  await write((api) => api.PUT("/join-links/members/{playerId}", { params: { path: player }, body: { code } }));
}

/** One that's on already stays as it is. */
export async function turnOnJoinLink(formData: FormData) {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Makes a new link, and the old one stops working. */
export async function resetJoinLink(formData: FormData) {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.POST("/clubs/{clubId}/join-link/reset", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Nobody can ask to join until it's on again. */
export async function turnOffJoinLink(formData: FormData) {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Social draws and league starts read the rating worked out from results (ADR-0044), or go back to each member's level. */
export async function setClubRatingSwitch(formData: FormData) {
  const path = ids(formData, "clubId");
  const uses = formData.get("usesWorkedOutRating");
  if (!path || (uses !== "true" && uses !== "false")) return;
  await write((api) => api.PUT("/clubs/{clubId}/rating-switch", { params: { path }, body: { usesWorkedOutRating: uses === "true" } }), {
    refresh: clubHref(path.clubId),
  });
}

export async function approveClubMember(formData: FormData) {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/members/{playerId}/approval", { params: { path } }));
}

/** A Manager declines a request to join, or removes a member. */
export async function removeClubMember(formData: FormData) {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/members/{playerId}", { params: { path } }));
}

/**
 * A Manager lets someone into a Club by email, on its page's "Add someone"
 * form. With a name, that Player is added now (`POST …/players`), and the
 * address's other Players come in with it; a name the address already holds
 * adds nobody new. Without one, the email is pre-approved (`POST …/invites`):
 * its Players are in now, or once they sign in and save a name.
 */
export async function addToClub(formData: FormData) {
  const path = ids(formData, "clubId");
  if (!path) return;
  const email = formData.get("email");
  const name = formData.get("name") ?? "";
  const page = clubHref(path.clubId);
  const add = addNotices.at(page);
  const badEmail = add.on(400, "email");
  if (typeof email !== "string" || typeof name !== "string") refuse(badEmail);

  if (name.trim() === "") {
    return write((api) => api.POST("/clubs/{clubId}/invites", { params: { path }, body: { email } }), {
      refused: badEmail,
      land: addNotices.at(`${page}?email=${encodeURIComponent(email.trim())}`).done("invited"),
    });
  }
  await write((api) => api.POST("/clubs/{clubId}/players", { params: { path }, body: { name, email } }), {
    refused: add.on(400, "player"),
    // The Player's name as held: one the address had already keeps its own spelling.
    land: (player) => addNotices.at(`${page}?name=${encodeURIComponent(player.name)}`).done("added"),
  });
}

/** A Club's manager lets a member of it create Leagues there, and run those they create. */
export async function grantLeagueManagerRole(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

/** A Club's manager takes the League manager role, and with it the Leagues they run, until it's given back. */
export async function removeLeagueManagerRole(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

/** A Club's manager makes a member of it a Social manager, who runs the Socials they create or are given. */
export async function grantSocialManagerRole(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

/** A Club's manager takes the Social manager role. A League manager role held beside it stays. */
export async function removeSocialManagerRole(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

/**
 * A Club's manager gives a member a Level, on its Members page, and comes back
 * to the same view of it. It's that Club's own: who its Socials are for, 1 to 5
 * with 5 the strongest, or none, and where their Rating from results starts.
 */
export async function setLevel(formData: FormData) {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  const name = formData.get("name");
  const level = formData.get("level") ?? "";
  const view = formData.get("view");
  const page = membersHref(path.clubId, membersView(Object.fromEntries(new URLSearchParams(typeof view === "string" ? view : ""))));
  const members = levelNotices.at(page);
  const invalid = members.on(400, "invalid");
  if (typeof name !== "string" || typeof level !== "string" || (level !== "" && !/^[1-5]$/.test(level))) refuse(invalid);

  // 404: they left the Club meanwhile. Nothing is saved, and the page says so.
  await write(
    (api) =>
      api.PUT("/clubs/{clubId}/members/{playerId}/level", { params: { path }, body: { level: level === "" ? null : Number(level) } }),
    {
      refresh: membersHref(path.clubId),
      refused: [invalid, members.on(404, "gone")],
      land: levelNotices.at(`${page}${page.includes("?") ? "&" : "?"}name=${encodeURIComponent(name)}`).done("saved"),
    },
  );
}

/** A court from its form: its number, surface and lights. Null if one isn't as the form offers. */
function courtFromForm(formData: FormData) {
  const number = formData.get("number");
  const surface = formData.get("surface");
  if (
    typeof number !== "string" ||
    !/^\d{1,2}$/.test(number.trim()) ||
    Number(number) < COURT_NUMBERS.min ||
    Number(number) > COURT_NUMBERS.max ||
    !COURT_SURFACES.some((offered) => offered === surface)
  ) {
    return null;
  }
  return {
    number: Number(number),
    surface: surface as (typeof COURT_SURFACES)[number],
    // An unticked box sends nothing.
    lights: formData.get("lights") === "on",
  };
}

/** A court's form refused: its values aren't ones the form offers, or the API's. */
const courtRefused = (clubId: string) => courtNotices.at(clubHref(clubId)).on(400, "invalid");

/** Back to its Club's page from a court's form: saved, or its number taken, or refused. */
const backFromCourt = (clubId: string, number: number): Triage => ({
  refresh: clubHref(clubId),
  refused: [courtNotices.at(clubHref(clubId)).on(409), courtRefused(clubId)],
  land: courtNotices.at(`${clubHref(clubId)}?court=${number}`).done("saved"),
});

/** A Club's manager adds one of its courts: its Socials can pick it from then on. */
export async function addClubCourt(formData: FormData) {
  const path = ids(formData, "clubId");
  if (!path) return;
  const court = courtFromForm(formData);
  if (!court) refuse(courtRefused(path.clubId));
  await write((api) => api.POST("/clubs/{clubId}/courts", { params: { path }, body: court }), backFromCourt(path.clubId, court.number));
}

/** A Club's manager changes one of its courts: its number, surface and lights. */
export async function updateClubCourt(formData: FormData) {
  const path = ids(formData, "clubId", "courtId");
  if (!path) return;
  const court = courtFromForm(formData);
  if (!court) refuse(courtRefused(path.clubId));
  await write(
    (api) => api.PUT("/clubs/{clubId}/courts/{courtId}", { params: { path }, body: court }),
    backFromCourt(path.clubId, court.number),
  );
}

/** A closure's days from its form: a first day, and a last day or none. Null if they aren't whole days, in order. */
function closureFromForm(formData: FormData) {
  const firstDay = formData.get("firstDay");
  const lastDay = formData.get("lastDay") || null;
  if (!isDay(firstDay) || (lastDay !== null && (!isDay(lastDay) || lastDay < firstDay))) return null;
  return { firstDay, lastDay };
}

/** A closure form's court: the path's ids, and the court's number, which the landing names. Null if either isn't one. */
function closureCourt<const K extends string>(formData: FormData, ...names: K[]) {
  const path = ids(formData, ...names);
  const number = formData.get("number");
  return path && typeof number === "string" && /^\d{1,2}$/.test(number) ? { path, number } : null;
}

/** A closure's form refused: its days aren't ones the form offers, or the API's. */
const closureRefused = (clubId: string) => closureNotices.at(clubHref(clubId)).on(400, "invalid");

/** Back to its Club's page from a court's closure, naming the court: saved or removed, or refused. */
const backFromClosure = (clubId: string, number: string, done: "saved" | "removed"): Triage => ({
  refresh: clubHref(clubId),
  refused: closureRefused(clubId),
  land: closureNotices.at(`${clubHref(clubId)}?court=${number}`).done(done),
});

/**
 * A Club's manager closes one of its courts for some days, or until further notice. A heads-up for its Socials'
 * managers: their weeks still play on it (ADR-0045).
 */
export async function addCourtClosure(formData: FormData) {
  const court = closureCourt(formData, "clubId", "courtId");
  if (!court) return;
  const body = closureFromForm(formData);
  if (!body) refuse(closureRefused(court.path.clubId));
  await write(
    (api) => api.POST("/clubs/{clubId}/courts/{courtId}/closures", { params: { path: court.path }, body }),
    backFromClosure(court.path.clubId, court.number, "saved"),
  );
}

/** A Club's manager changes the days a court is closed. */
export async function updateCourtClosure(formData: FormData) {
  const court = closureCourt(formData, "clubId", "courtId", "closureId");
  if (!court) return;
  const body = closureFromForm(formData);
  if (!body) refuse(closureRefused(court.path.clubId));
  await write(
    (api) => api.PUT("/clubs/{clubId}/courts/{courtId}/closures/{closureId}", { params: { path: court.path }, body }),
    backFromClosure(court.path.clubId, court.number, "saved"),
  );
}

/**
 * A Club's manager removes a court's closure: set by mistake, or called off. One gone already (another manager removed
 * it) is a lost race: the page comes back, saying nothing.
 */
export async function removeCourtClosure(formData: FormData) {
  const court = closureCourt(formData, "clubId", "courtId", "closureId");
  if (!court) return;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/courts/{courtId}/closures/{closureId}", { params: { path: court.path } }),
    backFromClosure(court.path.clubId, court.number, "removed"),
  );
}

/** A Manager takes back an invite. Players it already let in stay members. */
export async function withdrawClubInvite(formData: FormData) {
  const path = ids(formData, "clubId", "inviteId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/invites/{inviteId}", { params: { path } }));
}

/**
 * One of this login's Players leaves a Club, or takes back a request that is
 * still waiting. The Player is checked against the ones this login holds; the
 * API checks again.
 */
export async function leaveClub(formData: FormData) {
  const path = ids(formData, "clubId", "playerId");
  const viewer = await getViewer();
  if (!path || !viewer.players.some((player) => player.id === path.playerId)) {
    return;
  }
  await write((api) => api.DELETE("/players/{playerId}/clubs/{clubId}", { params: { path } }));
}

/**
 * The signed-in User turns their notifications on or off, on Profiles. Answers whether it saved, for the switch
 * to say so; Profiles comes back with the switch as saved.
 */
export async function setNotifications(on: boolean): Promise<"saved" | "failed"> {
  if (typeof on !== "boolean") return "failed";

  const api = await apiWithSession();
  const { response } = await api.PUT("/notifications/preference", { body: { on } });
  if (!response.ok) return "failed";
  revalidatePath("/profiles");
  return "saved";
}

/** A Club's name refused, on the Admin page: by the API, or before asking it when the form's values aren't ones it sends. */
const clubNameRefused = clubNotices.at("/admin").on(400, "name");

/**
 * An Admin creates a Club. Pages that list Clubs show it: the whole app refreshes, and Admin comes back without a
 * refusal from before.
 */
export async function createClub(formData: FormData) {
  const name = formData.get("name");
  if (typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.POST("/clubs", { body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

export async function renameClub(formData: FormData) {
  const path = ids(formData, "clubId");
  const name = formData.get("name");
  if (!path || typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.PUT("/clubs/{clubId}", { params: { path }, body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

/** It takes effect on that User's next request. */
export async function makeClubManager(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

export async function removeClubManager(formData: FormData) {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

/** It takes effect on that User's next request. */
export async function grantAdmin(formData: FormData) {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.PUT("/users/{userId}/roles/{role}", { params: { path: { ...path, role: "Admin" } } }));
}

/** The Admin page at the search, Club and page of the Users list a form was on, to come back to with a refusal. */
function adminPage(formData: FormData): string {
  const search = formData.get("q");
  const club = formData.get("club");
  const offset = formData.get("offset");
  return adminHref({
    search: typeof search === "string" ? search.trim() : "",
    club: isId(club) ? club : "",
    offset: typeof offset === "string" ? Math.max(0, Number.parseInt(offset, 10) || 0) : 0,
  });
}

/**
 * An Admin takes the Admin role from a User. The API refuses (409) to remove it
 * from the last one or from one set in configuration; the page disables those
 * buttons, so a refusal means the list changed underneath it.
 */
export async function revokeAdmin(formData: FormData) {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.DELETE("/users/{userId}/roles/{role}", { params: { path: { ...path, role: "Admin" } } }), {
    refused: roleNotices.at(adminPage(formData)).on(409, "admin-kept"),
  });
}

/**
 * An Admin deletes a User (ADR-0024): their Players show as "Former
 * player" in results, and their sign-in ends. The API refuses (409) the
 * Admin's own account, an Admin by configuration and the last Admin; the page
 * offers none of those, so a refusal means the list changed underneath it.
 */
export async function deleteUser(formData: FormData) {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.DELETE("/users/{userId}", { params: { path } }), {
    // The API's type, or the same words for any other 409.
    refused: removalNotices.at(adminPage(formData)).on(409, "user-kept"),
  });
}

/**
 * A Player's default times: for each weekday any time or a window,
 * the time a day they pick takes unless it has its own. The Player is one
 * this login holds; the API checks again. A window without both times, or
 * ending before it starts, saves nothing. Back to the page, and to the
 * League the Player came from, if any.
 */
export async function saveDefaultTimes(formData: FormData) {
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
