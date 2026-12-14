"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminHref } from "@/lib/admin-href";
import { apiWithSession } from "@/lib/api/server";
import { clubHref, membersHref, membersView } from "@/lib/club";
import { isId } from "@/lib/ids";
import { isJoinCode, joinPath, type NameFormPage } from "@/lib/join";
import { ACTING_PLAYER_COOKIE, LAST_CLUB_COOKIE, cookieOptions, sessionCookie } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { LEAGUE_TYPES, type LeagueStructure, type LeagueType, type StageLengthUnit } from "@/lib/league";
import { COURT_NUMBERS, COURT_SURFACES, SOCIAL_FORMATS, SOCIAL_RATING_WEIGHTS, SOCIAL_SINGLES, isWeekDate } from "@/lib/social";
import { WEEKDAYS, hhmm, isTime } from "@/lib/times";
import { ids, refuse, write, writeCall, writeForm, type Reply, type Triage, type Written } from "@/lib/writes";
import { welcomeNotices } from "@/app/(app)/notices";
import { arrangementNotices, scoreNotices, subNotices } from "@/app/(app)/games/[gameId]/notices";
import { scoreFormNotices } from "@/app/(app)/games/[gameId]/score/notices";
import { availabilityNotices } from "@/app/(app)/leagues/[leagueId]/availability/notices";
import { joinNotices } from "@/app/(app)/leagues/notices";
import { clubNotices, removalNotices, roleNotices } from "@/app/(app)/admin/notices";
import { levelNotices } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
import { addNotices, closureNotices, courtNotices } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { closeNotices } from "@/app/(app)/manage/leagues/[leagueId]/close/notices";
import {
  entryNotices,
  leagueNotices,
  managerNotices,
  moveNotices,
  stageNotices,
  subsNotices,
  teamNotices,
  withdrawalNotices,
} from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { startNotices } from "@/app/(app)/manage/leagues/[leagueId]/start/notices";
import { socialManagerNotices, socialNotices } from "@/app/(app)/manage/socials/[socialId]/notices";
import {
  drawChangeNotices,
  drawNotices,
  drawRemovalNotices,
  listNotices,
  socialWeekNotices,
} from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { weekNotices } from "@/app/(app)/profiles/[playerId]/default-times/notices";
import { playerNotices } from "@/app/(app)/profiles/notices";
import { replyNotices } from "@/app/(app)/socials/[socialId]/weeks/[date]/notices";
import { partnerNotices } from "@/components/partner-messages";
import { socialFormRefusal } from "@/components/social-form-refusals";
import { socialGameNotices, socialScoreNotices } from "@/components/social-score-notices";
import { tieNotices } from "@/components/tie-mark-notices";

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

/** Social draws and league starts read the rating worked out from results (ADR-0044), or go back to the one given. */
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

/** The API's range for a Rating (Player.MinRating to MaxRating), as a whole number. */
const RATING_PATTERN = /^[1-9][0-9]{0,4}$/;
const MAX_RATING = 10_000;

/**
 * A Club's manager gives a member a Level and a Rating, on its Members page,
 * and comes back to the same view of it. Both are that Club's own. Level says
 * who its Socials are for, 1 to 5 with 5 the strongest, or none. Rating evens
 * out games. Each has its own route, so the two go one after the other, the
 * Rating only once the Level is saved.
 */
export async function setLevelAndRating(formData: FormData) {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  const name = formData.get("name");
  const level = formData.get("level") ?? "";
  const rating = formData.get("rating");
  const view = formData.get("view");
  const page = membersHref(path.clubId, membersView(Object.fromEntries(new URLSearchParams(typeof view === "string" ? view : ""))));
  const members = levelNotices.at(page);
  const invalid = members.on(400, "invalid");
  if (
    typeof name !== "string" ||
    typeof level !== "string" ||
    (level !== "" && !/^[1-5]$/.test(level)) ||
    typeof rating !== "string" ||
    !RATING_PATTERN.test(rating.trim()) ||
    Number(rating) > MAX_RATING
  ) {
    refuse(invalid);
  }

  // 404: they left the Club meanwhile. Nothing (more) is saved, and the page says so.
  const triage = { refresh: membersHref(path.clubId), refused: [invalid, members.on(404, "gone")] } as const;
  await write(
    (api) =>
      api.PUT("/clubs/{clubId}/members/{playerId}/level", { params: { path }, body: { level: level === "" ? null : Number(level) } }),
    triage,
  );
  await write(
    (api) => api.PUT("/clubs/{clubId}/members/{playerId}/rating", { params: { path }, body: { rating: Number(rating.trim()) } }),
    { ...triage, land: levelNotices.at(`${page}${page.includes("?") ? "&" : "?"}name=${encodeURIComponent(name)}`).done("saved") },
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

/** The League's Manager page, where its Manager's writes land. */
const leaguePage = (leagueId: string) => `/manage/leagues/${leagueId}`;

/**
 * Someone who runs a League gives it to another to run beside them: a manager of its Club to anyone with a
 * player there, making them a League manager; its own managers to a League manager. A refusal goes back to the page by
 * its type: no player in the Club any more (`no-player-in-club`), or not a League manager (`not-a-league-manager`).
 * Otherwise back to the page without any message from before, as for a Social.
 */
export async function assignLeagueManager(formData: FormData) {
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

/**
 * Someone who runs a League takes it from another who does. Its own managers can't take it from
 * themselves, and aren't offered it; a refusal (`self-removal`) says so all the same. Otherwise back to the page
 * without any message from before.
 */
export async function unassignLeagueManager(formData: FormData) {
  const path = ids(formData, "leagueId", "userId");
  if (!path) return;
  const page = leaguePage(path.leagueId);
  await write((api) => api.DELETE("/leagues/{leagueId}/managers/{userId}", { params: { path } }), {
    refused: managerNotices.at(page).on(409),
    lostRace: [403],
    land: page,
  });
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

/** The setup form's fields, as the API takes them. Null if a value isn't one the form offers. */
function leagueFromForm(formData: FormData) {
  const text = (key: string) => {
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
  // Only a Divisional League of Teams has a Division size (ADR-0031); the API refuses one otherwise.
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
  } as const;
}

/** A refusal comes back as the API's own messages, which the setup page shows next to the fields they name. */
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
 * A Player asks to join a League, alone or, in a doubles League, with the
 * partner picked by name. The Player comes from the form and is checked
 * against this login's, as for `askToJoinClub`; the partner is checked by the API.
 * A refusal about the partner, or one because the League has ended, goes back
 * to the Leagues page by its type; asked already, or already in, the refreshed
 * page shows.
 */
export async function askToJoinLeague(formData: FormData) {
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
      api.POST("/leagues/{leagueId}/join-requests", {
        params: { path: { leagueId: path.leagueId } },
        body: { playerId: path.playerId, partnerId },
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

/**
 * The Player who asked to join a League, or the partner they named, takes the
 * request back while it waits. The API checks that this login holds one
 * of them. A 409 means it's decided: the refreshed page shows that.
 */
export async function takeBackLeagueJoinRequest(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/join-requests/{playerId}", { params: { path } }));
}

/**
 * Where a Manager's decision on a Join Request, or a Player added or taken out, lands. A 409 goes back to the page: a
 * pair the partner keeps from being approved, or a Team on the ladder, by its type; any other is a race (another
 * Manager decided first, or the Player left the Club).
 */
const backFromEntry = (leagueId: string): Triage => ({
  refused: entryNotices.at(leaguePage(leagueId)).on(409, "conflict"),
});

/** A pair asking together comes in as a Team. */
export async function approveLeagueJoinRequest(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/approval", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

/** The Player who asked can't ask again, though they can be added. */
export async function rejectLeagueJoinRequest(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", { params: { path } }),
    backFromEntry(path.leagueId),
  );
}

/** A Manager adds a Club Player straight in, with no request to approve. */
export async function addLeagueParticipant(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

/** A Manager takes a Player out of a League before they play: before the start, or off its ladder after it. They may ask to join again. */
export async function removeLeagueParticipant(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/participants/{playerId}", { params: { path } }), backFromEntry(path.leagueId));
}

/**
 * A Player asks to leave a running League: their Team withdraws if a
 * Manager accepts. A 409 (asked already, already withdrawn, or no longer on
 * an open Stage's ladder) and a 404 need no message: the refreshed card shows
 * where things stand.
 */
export async function askToWithdraw(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) =>
    api.POST("/leagues/{leagueId}/withdrawals", { params: { path: { leagueId: path.leagueId } }, body: { playerId: path.playerId } }),
  );
}

/** A Player takes back their waiting request to leave. A 404 means a Manager decided it first, which the refreshed card shows. */
export async function cancelWithdrawal(formData: FormData) {
  const path = ids(formData, "leagueId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } }));
}

/**
 * A Manager accepts or declines a request to leave. `accept` must be
 * "true" or "false": a missing or mistyped one is dropped, never read as a
 * decline. A 409 goes back to the page by its type (another Manager decided
 * first, or the Stage has closed since).
 */
export async function decideWithdrawal(formData: FormData) {
  const path = ids(formData, "leagueId", "requestId");
  const decision = formData.get("accept");
  if (!path || (decision !== "true" && decision !== "false")) return;
  await write(
    (api) => api.PUT("/leagues/{leagueId}/withdrawals/{requestId}", { params: { path }, body: { accept: decision === "true" } }),
    { refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409, "conflict") },
  );
}

/**
 * A Manager withdraws a Team straight away, with no request. A 409 goes back to the page by its type: the Team has
 * withdrawn already, or isn't on an open Stage's ladder any more.
 */
export async function withdrawTeam(formData: FormData) {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.PUT("/leagues/{leagueId}/teams/{teamId}/withdrawal", { params: { path } }), {
    refused: withdrawalNotices.at(leaguePage(path.leagueId)).on(409),
  });
}

/** Where a partner form goes back to: the League's Manager page, or its close screen. */
const partnerBack = (leagueId: string, returnTo: FormDataEntryValue | null) =>
  partnerNotices.at(returnTo === "close" ? `${leaguePage(leagueId)}/close` : leaguePage(leagueId));

/**
 * The League's Manager changes a doubles Team's partner: `when` is "now", with the new partner, who plays the Team's
 * Games still to play, or "close", when the Player leaving goes at the close and the Team plays on with subs until
 * then. A refusal goes back by the API's type, or the form's own.
 */
export async function changePartner(formData: FormData) {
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

/**
 * The League's Manager takes back a partner leaving at the close: they stay after all. Nothing to take back (a 404:
 * it was settled meanwhile) just reloads.
 */
export async function takeBackPartnerLeaving(formData: FormData) {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/teams/{teamId}/leaving", { params: { path } }), {
    land: partnerBack(path.leagueId, formData.get("returnTo")).done("stays"),
  });
}

/**
 * A Manager makes a Team of two unpaired Players in a doubles League. A
 * Player already paired, or no longer in the League, comes back as a conflict;
 * the same Player twice, as a bad pairing.
 */
export async function pairTeam(formData: FormData) {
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

/** A Manager breaks up a doubles Team: both Players stay in the League, unpaired. */
export async function unpairTeam(formData: FormData) {
  const path = ids(formData, "leagueId", "teamId");
  if (!path) return;
  await write((api) => api.DELETE("/leagues/{leagueId}/teams/{teamId}", { params: { path } }), {
    refused: teamNotices.at(leaguePage(path.leagueId)).on(409, "conflict"),
  });
}

/**
 * A Manager starts a Divisional League with the ladder they confirmed:
 * `ladder` in order, top first, its Division sizes (ADR-0031), then who they
 * left out and who the start removes, as the Start screen showed them. If the
 * League changed since, the API refuses (`league-changed`) and the screen
 * reloads with the new proposal.
 */
export async function startLeague(formData: FormData) {
  const path = ids(formData, "leagueId");
  if (!path) return;
  const listed = (field: string) => formData.getAll(field).filter(isId);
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

export async function renameLeague(formData: FormData) {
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
 * A League's Manager allows subs, or stops new ones. Ones already named
 * still play. It changes at any time, even after the start.
 */
export async function setSubstitutesAllowed(formData: FormData) {
  const path = ids(formData, "leagueId");
  const allowed = formData.get("allowed");
  if (!path || (allowed !== "true" && allowed !== "false")) return;
  // Its Games' Match screens offer a sub, or stop: the whole app refreshes.
  await write((api) => api.PUT("/leagues/{leagueId}/substitutes", { params: { path }, body: { allowed: allowed === "true" } }), {
    land: subsNotices.at(leaguePage(path.leagueId)).done(allowed === "true" ? "on" : "off"),
  });
}

/** The score form's last refusal, by the API's field names ("playedOn", "sets", "sets[1]"…); "form" is the form's own. */
export interface SubmitScoreState {
  errors: Record<string, string[]>;
}

/** A whole number of up to `digits` digits from a form field, or null when it's blank or isn't one. */
function wholeNumber(value: FormDataEntryValue | null | undefined, digits = 3): number | null {
  return typeof value === "string" && new RegExp(`^\\d{1,${digits}}$`).test(value) ? Number(value) : null;
}

/**
 * A Score from the score form: entered by a Player who played the Game,
 * corrected by one while the Stage is open, overridden by a Manager, or
 * recorded by a Manager for a Game nobody scored. A refusal of the Score
 * itself comes back as the API's own messages, which the form shows by the
 * field they name. A Score changed since the form opened reopens the form with
 * it as it is now (ADR-0018); any other refusal sends them back to the Match
 * screen to see why.
 */
export async function submitScore(_previous: SubmitScoreState, formData: FormData): Promise<SubmitScoreState> {
  const gameId = formData.get("gameId");
  const mode = formData.get("mode") ?? "enter";
  const playerId = formData.get("playerId");
  const version = wholeNumber(formData.get("version"), 10);
  const playedOn = formData.get("playedOn");
  const firsts = formData.getAll("first").map((value) => wholeNumber(value));
  const seconds = formData.getAll("second").map((value) => wholeNumber(value));
  const firstTiebreaks = formData.getAll("firstTiebreak");
  const secondTiebreaks = formData.getAll("secondTiebreak");
  const winner = formData.get("retirementWinner");
  const invalid = { errors: { form: ["Some of the values weren't ones this form offers. Reload and try again."] } };
  if (!isId(gameId) || typeof playedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(playedOn)) {
    return invalid;
  }
  if (
    (mode !== "enter" && mode !== "correct" && mode !== "override" && mode !== "record") ||
    ((mode === "enter" || mode === "correct") && !isId(playerId)) ||
    ((mode === "correct" || mode === "override") && version === null) ||
    firsts.length !== seconds.length ||
    firstTiebreaks.length !== firsts.length ||
    secondTiebreaks.length !== firsts.length ||
    firsts.some((value) => value === null) ||
    seconds.some((value) => value === null) ||
    (winner !== null && winner !== "1" && winner !== "2")
  ) {
    return invalid;
  }

  const entry = {
    playedOn,
    sets: firsts.map((first, index) => ({
      first: first!,
      second: seconds[index]!,
      firstTiebreak: wholeNumber(firstTiebreaks[index]),
      secondTiebreak: wholeNumber(secondTiebreaks[index]),
    })),
    retirementWinner: winner === null ? null : Number(winner),
  };
  const path = { params: { path: { gameId } } };
  const score = scoreNotices.at(`/games/${gameId}`);
  return writeForm(
    async (api) =>
      mode === "enter"
        ? api.POST("/games/{gameId}/score", { ...path, body: { ...entry, playerId: playerId as string } })
        : mode === "correct"
          ? api.PUT("/games/{gameId}/score", { ...path, body: { ...entry, playerId: playerId as string, version: version! } })
          : mode === "override"
            ? api.PUT("/games/{gameId}/score/override", { ...path, body: { ...entry, version: version! } })
            : api.POST("/games/{gameId}/score/record", { ...path, body: entry }),
    {
      refused: [scoreFormNotices.at(`/games/${gameId}/score`).on(409, ["score-changed"]), score.on(403, "not-in-game"), score.on(409)],
      // The ladder, the Leagues list and the Match screen all show it.
      land: score.done(mode),
    },
  );
}

/**
 * A Manager marks a Game not played, or undoes that. The Match screen
 * it came from shows the result; a Game scored or a Stage closed meanwhile
 * comes back as the refusal it is.
 */
async function setPlayed(formData: FormData, played: boolean) {
  const path = ids(formData, "gameId");
  if (!path) return;
  const score = scoreNotices.at(`/games/${path.gameId}`);
  await write(
    (api) =>
      played ? api.DELETE("/games/{gameId}/not-played", { params: { path } }) : api.PUT("/games/{gameId}/not-played", { params: { path } }),
    { refused: score.on(409), land: score.done(played ? "unvoid" : "void") },
  );
}

export async function voidGame(formData: FormData) {
  await setPlayed(formData, false);
}

export async function unvoidGame(formData: FormData) {
  await setPlayed(formData, true);
}

/** The close form's last refusal, by the API's field names ("nextStartDate"…); "form" is the form's own. */
export interface CloseStageState {
  errors: Record<string, string[]>;
}

/**
 * A Manager closes the current Stage as the close screen showed it:
 * each Division's final order, the waiting Teams they ticked, and the next
 * Stage's dates. Dates the API refuses come back to the form; a close that no
 * longer matches the League (a score changed, a Team went) reloads the screen
 * and says so.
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
  const date = (value: FormDataEntryValue | null) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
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

/**
 * A Manager moves a Team on the ladder to another Division mid-Stage.
 * The League's page says what happened, or why it couldn't.
 */
export async function moveTeam(formData: FormData) {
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

/**
 * A Foursomes Player says who goes up, or down, of the Players level on games
 * in their Division, as they settled it. The Player is the one
 * this login acts as, checked against the ones it holds; the API checks they
 * are in that Division. Back to where it was said: a Game, or the ladder.
 */
export async function markTie(formData: FormData) {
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
      api.PUT("/leagues/{leagueId}/tie-marks", {
        params: { path: { leagueId: path.leagueId } },
        body: { playerId: path.playerId, division, place, teamId: team.teamId },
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

/** A whole day as the API takes it: YYYY-MM-DD. */
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A "From – to" in the form: both times, in order, as the API takes them; "invalid" otherwise. */
function windowOf(formData: FormData, name: string): { from: string; to: string } | "invalid" {
  const from = formData.get(`${name}-from`);
  const to = formData.get(`${name}-to`);
  // Both ends, the second after the first: the API says so too, but a refusal here keeps the rest of the form's work.
  return isTime(from) && isTime(to) && hhmm(from) < hhmm(to) ? { from: hhmm(from), to: hhmm(to) } : "invalid";
}

/**
 * A Player saves the days they're free in their League's current Stage: every
 * day ticked, each at the default time for its weekday, any time, or its own
 * window, replacing the last ones. A day not ticked isn't free, whatever its
 * row in the list still says; a day ticked with no row (a new tick, without
 * script) takes its default. The Player is the one this login acts as, checked
 * against the ones it holds; the API checks again. A window without both
 * times, or ending before it starts, saves nothing.
 */
export async function saveAvailability(formData: FormData) {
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

/**
 * A Player in a Game sets the Date its Players agreed with its start time,
 * and the Court note; an empty Date clears them. A Date needs a time. The last
 * change stands. Back to the Game, which says how it went.
 */
export async function arrangeGame(formData: FormData) {
  const ours = ids(formData, "gameId", "playerId");
  const date = formData.get("date");
  const startTime = formData.get("startTime");
  const court = formData.get("court");
  if (!ours) return;
  const { gameId, playerId } = ours;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;
  const arrangement = arrangementNotices.at(`/games/${gameId}`);
  const invalid = arrangement.on(400, "invalid");
  // Only an empty field clears the Date: anything else that isn't a day is refused, not taken as "none".
  if (typeof date === "string" && date.trim() !== "" && !isDay(date)) refuse(invalid);
  if (isDay(date) && !isTime(startTime)) refuse(arrangement.on(400, "time"));

  await write(
    (api) =>
      api.PUT("/games/{gameId}/date", {
        params: { path: { gameId } },
        body: {
          playerId,
          date: isDay(date) ? date : null,
          startTime: isDay(date) && isTime(startTime) ? hhmm(startTime) : null,
          court: typeof court === "string" && court.trim() ? court : null,
        },
      }),
    {
      refused: [invalid, arrangement.on(403, "not-in-game"), arrangement.on(409)],
      // Clearing the date has its own message: nothing is agreed then.
      land: arrangement.done(isDay(date) ? "arranged" : "unarranged"),
    },
  );
}

/** The Acting Player a sub form acts as: one this login holds, or none when the League's manager acts. */
async function subActor(formData: FormData): Promise<string | null | undefined> {
  const playerId = formData.get("playerId");
  if (playerId === null || playerId === "") return null;
  if (!isId(playerId)) return undefined;
  const viewer = await getViewer();
  return viewer.players.some((player) => player.id === playerId) ? playerId : undefined;
}

/**
 * A sub plays one Game for a regular Player who can't make it: named,
 * or changed, by a Player on that Side or by the League's manager. It stands
 * at once. A refusal goes back to the Match screen, which says why.
 */
export async function nameSubstitute(formData: FormData) {
  const game = ids(formData, "gameId");
  if (!game) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;
  const sub = subNotices.at(`/games/${game.gameId}`);
  const replaced = ids(formData, "replacedPlayerId");
  if (!replaced) refuse(sub.on(400, "who"));
  const substitute = ids(formData, "substituteId");
  if (!substitute) refuse(sub.on(400, "pick"));

  await write(
    (api) =>
      api.PUT("/games/{gameId}/substitutes/{replacedPlayerId}", {
        params: { path: { ...game, ...replaced } },
        body: { playerId, ...substitute },
      }),
    {
      // 400: not an active member of the Club, by the time it reached the API.
      refused: [sub.on(400, "not-member"), sub.on(403, "not-on-side"), sub.on(409)],
      // Home's games, and the sub's own Home, change too.
      land: sub.done("named"),
    },
  );
}

/** The regular Player plays their Game again: their sub is taken out, even with subs turned off. */
export async function removeSubstitute(formData: FormData) {
  const path = ids(formData, "gameId", "replacedPlayerId");
  if (!path) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;

  const sub = subNotices.at(`/games/${path.gameId}`);
  await write(
    (api) => api.DELETE("/games/{gameId}/substitutes/{replacedPlayerId}", { params: { path, query: playerId ? { playerId } : {} } }),
    { refused: [sub.on(403, "not-on-side"), sub.on(409)], land: sub.done("removed") },
  );
}

/** A Social form's last refusal, by the API's field names ("name", "roundMinutes", "riverStart"…); "form" is the form's own. */
export interface SocialFormState {
  errors: Record<string, string[]>;
}

const FORMATS = SOCIAL_FORMATS.map((option) => option.value);
const SINGLES = SOCIAL_SINGLES.map((option) => option.value);
const RATING_WEIGHTS = SOCIAL_RATING_WEIGHTS.map((option) => option.value);
const offered = <T extends string>(options: readonly T[], value: unknown): value is T => options.some((option) => option === value);
const NOT_OFFERED: SocialFormState = { errors: { form: ["Some of the choices weren't ones this form offers. Reload and try again."] } };

/** A whole number from a form field, or null when it's blank; NaN when it isn't one. */
const wholeOrBlank = (value: FormDataEntryValue | null) =>
  typeof value !== "string" || value.trim() === "" ? null : /^\d{1,5}$/.test(value.trim()) ? Number(value) : Number.NaN;

/**
 * A number the API needs, from a form field: one that's blank or isn't whole goes as 0, which the API refuses with its
 * own words beside the field ("A round lasts from 5 to 180 minutes."). JSON has no NaN, and a null it can't bind says
 * nothing about which field.
 */
const wholeForApi = (value: FormDataEntryValue | null) => {
  const number = wholeOrBlank(value);
  return number === null || Number.isNaN(number) ? 0 : number;
};

/** A Level from a form's select: blank is any level; one that isn't whole goes as 0, which the API refuses. */
const levelForApi = (value: FormDataEntryValue | null) => {
  const level = wholeOrBlank(value);
  return level === null ? null : Number.isNaN(level) ? 0 : level;
};

/**
 * What a week can set for itself, from a Social's or a week's form: its times, courts, format with the river's round-1
 * start (only for the river), and singles. Null if a value isn't one the form offers.
 */
function weekSettingsFromForm(formData: FormData) {
  const startTime = formData.get("startTime");
  const endTime = formData.get("endTime");
  const format = formData.get("format");
  const riverStart = formData.get("riverStart");
  const singles = formData.get("singles");
  if (!isTime(startTime) || !isTime(endTime) || !offered(FORMATS, format) || !offered(SINGLES, singles)) {
    return null;
  }
  const river = format === "UpAndDownTheRiver";
  if (river && riverStart !== "ByLevel" && riverStart !== "AtRandom") {
    return null;
  }
  return {
    startTime: hhmm(startTime),
    endTime: hhmm(endTime),
    // The courts picked, in the form's order, the top court first. The API refuses none, or one that isn't the Club's.
    courtIds: formData.getAll("courtIds").filter(isId),
    format,
    // Only the river draws round 1 on its own: a start left from a format picked before is dropped.
    riverStart: river ? (riverStart as "ByLevel" | "AtRandom") : null,
    singles,
  };
}

/** A Social's settings from its form: the week's, and its name, round, limits, Keep scores and how much its games count. */
function socialSettingsFromForm(formData: FormData) {
  const week = weekSettingsFromForm(formData);
  const name = formData.get("name");
  const gender = formData.get("gender") ?? "";
  // On the form whether scores are kept or not: hidden while they aren't, so it's kept for when they are again.
  const ratingWeight = formData.get("ratingWeight");
  if (
    !week ||
    typeof name !== "string" ||
    (gender !== "" && gender !== "Female" && gender !== "Male") ||
    !offered(RATING_WEIGHTS, ratingWeight)
  ) {
    return null;
  }
  return {
    ...week,
    name,
    roundMinutes: wholeForApi(formData.get("roundMinutes")),
    minLevel: levelForApi(formData.get("minLevel")),
    maxLevel: levelForApi(formData.get("maxLevel")),
    gender: gender === "" ? null : (gender as "Female" | "Male"),
    // The box is always on the form, so an unticked one, which sends nothing, means no scores.
    keepScores: formData.get("keepScores") === "on",
    ratingWeight,
  };
}

/** A 400 with no messages of the API's own: the form says what it says of a choice it doesn't offer. */
const badInForm = ({ status }: Reply) => (status === 400 ? NOT_OFFERED.errors : undefined);

/** The same, or why a Social, or a week, can't change now (a 409), on top of the form, which keeps what was typed. */
const refusedInForm = (reply: Reply) => badInForm(reply) ?? (reply.status === 409 ? { form: [socialFormRefusal(reply.type)] } : undefined);

/** A Social's page for its managers. */
const socialPage = (socialId: string) => `/manage/socials/${socialId}`;

/** A week of a Social, as a form names it: a week is its date. */
interface SocialWeek {
  socialId: string;
  date: string;
}

function socialAndWeek(formData: FormData): SocialWeek | null {
  const path = ids(formData, "socialId");
  const date = formData.get("date");
  return path && isWeekDate(date) ? { ...path, date } : null;
}

/** A week's page for its managers. */
const weekPage = ({ socialId, date }: SocialWeek) => `${socialPage(socialId)}/weeks/${date}`;

/**
 * A Club's manager, or a Social manager there, creates a Social. It runs weekly from the first date on its weekday
 * still to come, and that week is open for replies at once. A refusal comes back as the API's own messages, which the
 * form shows beside the fields they name.
 */
export async function createSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = ids(formData, "clubId");
  const weekday = formData.get("weekday");
  const settings = socialSettingsFromForm(formData);
  if (!path || !settings || !offered(WEEKDAYS, weekday)) {
    return NOT_OFFERED;
  }

  return writeForm((api) => api.POST("/clubs/{clubId}/socials", { params: { path }, body: { ...settings, weekday } }), {
    inForm: badInForm,
    land: ({ id }) => socialNotices.at(socialPage(id)).done("created"),
  });
}

/**
 * Its manager changes a Social's settings: they reach every week not started yet, except what a week changed
 * for itself. Its weekday stays. A refusal comes back beside the fields, or, once it has ended, on top of the form.
 */
export async function updateSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = ids(formData, "socialId");
  const settings = socialSettingsFromForm(formData);
  if (!path || !settings) {
    return NOT_OFFERED;
  }

  return writeForm((api) => api.PUT("/socials/{socialId}", { params: { path }, body: settings }), {
    inForm: refusedInForm,
    land: socialNotices.at(socialPage(path.socialId)).done("saved"),
  });
}

/**
 * Its manager changes one week of a Social, for that week alone: its times, courts, format, singles and note,
 * until it starts. What's set back to the Social's follows the Social again.
 */
export async function updateSocialWeek(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = socialAndWeek(formData);
  const settings = weekSettingsFromForm(formData);
  const note = formData.get("note") ?? "";
  if (!path || !settings || typeof note !== "string") {
    return NOT_OFFERED;
  }

  return writeForm(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}", {
        params: { path },
        body: { ...settings, note: note.trim() === "" ? null : note },
      }),
    { inForm: refusedInForm, land: socialWeekNotices.at(weekPage(path)).done("saved") },
  );
}

/** Its manager ends a Social: the weeks not started go, with their lists. There's no undoing it. */
export async function endSocial(formData: FormData) {
  const path = ids(formData, "socialId");
  if (!path) return;
  await write((api) => api.POST("/socials/{socialId}/end", { params: { path } }), {
    land: socialNotices.at(socialPage(path.socialId)).done("ended"),
  });
}

/**
 * Back to a Social's page after a change to who runs it: refused by the API's type, which the page says, or else
 * without any message from before.
 */
const backFromSocialManagers = (socialId: string): Triage => ({
  refused: socialManagerNotices.at(socialPage(socialId)).on(409, "changed"),
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  lostRace: [403],
  land: socialPage(socialId),
});

/**
 * Someone who runs a Social gives it to a Social manager of its Club, who runs it beside them: a manager of
 * the Club, or one of its own managers. One who isn't a Social manager any more is refused (`not-a-social-manager`).
 */
export async function assignSocialManager(formData: FormData) {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/**
 * Someone who runs a Social takes it from another who does. The Club's managers still run it. Its own
 * managers can't take it from themselves, and aren't offered it; a refusal (`self-removal`) says so all the same.
 */
export async function unassignSocialManager(formData: FormData) {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/**
 * Back to a week's page after it's opened, cancelled or brought back, until it starts: what happened, or why not
 * by the API's 409 type.
 */
function backFromWeek(path: SocialWeek, done: "opened" | "cancelled" | "back"): Triage {
  const week = socialWeekNotices.at(weekPage(path));
  return { refused: week.on(409, "changed"), land: week.done(done) };
}

/** Its manager opens a week early: it takes replies from now until it starts, and its list can change until it ends. */
export async function openSocialWeek(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/open", { params: { path } }), backFromWeek(path, "opened"));
}

/** Its manager cancels a week. It counts as ended, so the week after it opens when the last one played ends. */
export async function cancelSocialWeek(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "cancelled"));
}

/** Its manager brings a cancelled week back, list and all, as it was. */
export async function uncancelSocialWeek(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "back"));
}

/**
 * Its manager puts a week's list in a new order, as the League start orders its ladder: every In, by
 * their id on the list, top first. Called on each move, from the list's up and down buttons. The page refreshes with
 * the order as saved, and the answer is "saved"; if the list changed meanwhile (`list-changed`), or the week can't
 * change now, it reloads saying why.
 */
export async function reorderSocialList(socialId: string, date: string, order: string[]): Promise<"saved" | undefined> {
  if (!isId(socialId) || !isWeekDate(date) || !Array.isArray(order) || !order.every(isId)) return;
  const path = { socialId, date };
  const list = listNotices.at(weekPage(path));
  const became = await writeCall((api) => api.PUT("/socials/{socialId}/sessions/{date}/list", { params: { path }, body: { order } }), {
    // 400: an id twice, from a page out of date: the list changed under it.
    refused: [list.on(400, "list-changed"), list.on(409, "changed")],
  });
  if (typeof became === "object") redirect(became.refused);
  return became;
}

/** Back to the week's page after a change to its list: what changed, by name, or why it didn't. */
const backFromList = (path: SocialWeek, land: Triage["land"]): Triage => ({
  refused: listNotices.at(weekPage(path)).on(409, "changed"),
  land,
});

/** Its manager adds a member to a week's list, In at the end, whatever the Social's limits. */
export async function addPlayerToSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  const page = weekPage(path);
  const player = ids(formData, "playerId");
  if (!player) refuse(listNotices.at(page).on(400, "pick"));
  await write(
    (api) => api.PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", { params: { path: { ...path, ...player } } }),
    // The page names them from its list: a member's name isn't on the form.
    backFromList(path, listNotices.at(`${page}?player=${player.playerId}`).done("added")),
  );
}

/** Its manager adds a guest to a week's list: someone with no account, by name, In at the end, with a Rating or a Level if given. */
export async function addGuestToSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  const name = formData.get("name");
  // The form asks for a level while the Club uses ratings from results (ADR-0044), and for a rating otherwise.
  const byLevel = formData.has("level");
  const rating = wholeOrBlank(formData.get("rating"));
  const level = wholeOrBlank(formData.get("level"));
  if (!path) return;
  const page = weekPage(path);
  const list = listNotices.at(page);
  const guest = list.on(400, byLevel ? "guest-level" : "guest");
  if (typeof name !== "string" || Number.isNaN(rating) || Number.isNaN(level)) refuse(guest);
  await write(
    (api) =>
      api.POST("/socials/{socialId}/sessions/{date}/list/guests", { params: { path }, body: byLevel ? { name, level } : { name, rating } }),
    {
      refused: [guest, list.on(409, "changed")],
      land: listNotices.at(`${page}?name=${encodeURIComponent(name.trim())}`).done("guest-added"),
    },
  );
}

/** A week's page for members, where they reply. */
const memberWeekPage = ({ socialId, date }: SocialWeek) => `/socials/${socialId}/weeks/${date}`;

/**
 * A member replies to a week of a Social for one of their Players: In, Maybe or Out, with "Happy to play
 * singles" where the week allows singles; Out sends no tick, since it clears it. The Player is one this login holds;
 * the API checks again, and the limits. Back to the week's page, which shows where they stand, or why the reply didn't
 * save, by the API's 409 type. A 400 (the week dropped singles meanwhile) reloads it as it is now.
 */
export async function replyToSocialWeek(formData: FormData) {
  const path = socialAndWeek(formData);
  const player = ids(formData, "playerId");
  const answer = formData.get("answer");
  if (!path || !player || (answer !== "In" && answer !== "Maybe" && answer !== "Out")) return;
  const viewer = await getViewer();
  if (!viewer.players.some(({ id }) => id === player.playerId)) return;

  // The Player travels beside the notice: the page names whose reply it was.
  const reply = replyNotices.at(`${memberWeekPage(path)}?player=${player.playerId}`);
  await write(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/replies/{playerId}", {
        params: { path: { ...path, ...player } },
        body: { answer, happyToPlaySingles: answer !== "Out" && formData.get("happyToPlaySingles") === "on" },
      }),
    { refused: [reply.on(400, "changed"), reply.on(409, "changed")], land: reply.done("saved") },
  );
}

/**
 * Its manager takes anyone off a week's list, on the night too: the rest keep their order, and a Player may reply
 * again while the week takes replies, until it starts.
 */
export async function removeFromSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  const entry = ids(formData, "entryId");
  const name = formData.get("name");
  if (!path || !entry) return;
  const page = weekPage(path);
  await write(
    (api) => api.DELETE("/socials/{socialId}/sessions/{date}/list/{entryId}", { params: { path: { ...path, ...entry } } }),
    backFromList(path, typeof name === "string" ? listNotices.at(`${page}?name=${encodeURIComponent(name)}`).done("removed") : page),
  );
}

/**
 * Its manager makes a week's draw, or makes it again, from the list's places as they are, while the week is
 * open, until it starts. Made again, it starts over from the list: names swapped in the draw go back.
 */
export async function makeSocialDraw(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  const draw = drawNotices.at(weekPage(path));
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/draw", { params: { path } }), {
    refused: draw.on(409, "changed"),
    land: draw.done(formData.get("again") === "1" ? "redrawn" : "drawn"),
  });
}

/** Its manager takes a week's draw away, in the same window as making it. The list stays as it is. */
export async function removeSocialDraw(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  const removal = drawRemovalNotices.at(weekPage(path));
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/draw", { params: { path } }), {
    refused: removal.on(409, "changed"),
    land: removal.done("undrawn"),
  });
}

/**
 * After a change to the draw from its names, called from the tap that makes it, as the list's moves are: the
 * page refreshes with the draw as it is now, and the answer is "saved", or the page saying why not, which the draw
 * goes to, having taken back what it said it did. A place or round the draw no longer has (a 400 or 404: made again
 * under the page) is things having moved.
 */
function backInDraw(path: SocialWeek): Pick<Triage, "refused" | "refreshRefused"> {
  const change = drawChangeNotices.at(weekPage(path));
  return { refused: [400, 404, 409].map((status) => change.on(status, "changed")), refreshRefused: true };
}

const isPlace = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;

/** Its manager swaps two places in one round of a week's draw, until the week ends: on any court, empty or not. */
export async function swapInSocialDraw(socialId: string, date: string, round: number, first: number, second: number): Promise<Written> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(round) || !isPlace(first) || !isPlace(second) || first === second) return;
  const path = { socialId, date };
  return writeCall(
    (api) =>
      api.POST("/socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps", {
        params: { path: { ...path, round } },
        body: { first, second },
      }),
    backInDraw(path),
  );
}

/**
 * Its manager gives someone waiting a place in a week's draw, for every round, until the week ends. Whoever held
 * it waits instead: the two swap places on the list too.
 */
export async function giveSocialDrawPlace(socialId: string, date: string, place: number, entryId: string): Promise<Written> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(place) || !isId(entryId)) return;
  const path = { socialId, date };
  return writeCall(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/draw/places/{place}", {
        params: { path: { ...path, place } },
        body: { entryId },
      }),
    backInDraw(path),
  );
}

/** Games a side won, from a form's number box: a whole number from 0 to 99, or null. */
function gamesOf(value: FormDataEntryValue | null): number | null {
  return typeof value === "string" && /^\d{1,2}$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** The week's page a score came from: its managers', or its members'. */
const scorePage = (formData: FormData, path: SocialWeek) => (formData.get("from") === "manage" ? weekPage(path) : memberWeekPage(path));

/** The statuses of a score, or a game added, that came too late: a game the draw no longer has (404), say. */
const MOVED_IN_DRAW = [403, 404, 409];

/**
 * Someone in a game, or whoever runs the Social, puts its score in: the games each side won, during or after
 * the session, where the week keeps scores. It's final at once; correcting it sends the version it was read with
 * (ADR-0018), so two at once can't overwrite each other unseen. Back to the week's page it came from: what went in, or
 * why not, by the API's type, with everything refreshed either way.
 */
export async function scoreSocialGame(formData: FormData) {
  const path = socialAndWeek(formData);
  const game = ids(formData, "gameId");
  if (!path || !game) return;
  const score = socialScoreNotices.at(`${scorePage(formData, path)}?game=${game.gameId}`);
  const side1 = gamesOf(formData.get("side1"));
  const side2 = gamesOf(formData.get("side2"));
  if (side1 === null || side2 === null) refuse(score.on(400, "games"));
  const version = formData.get("version");

  await write(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/games/{gameId}/score", {
        params: { path: { ...path, ...game } },
        body: { side1, side2, version: typeof version === "string" && /^\d+$/.test(version) ? Number(version) : null },
      }),
    {
      // A 400 is a level score in the river, or games out of range.
      refused: [score.on(400, side1 === side2 ? "level" : "games"), ...MOVED_IN_DRAW.map((status) => score.on(status, "changed"))],
      refreshRefused: true,
      land: score.done("saved"),
    },
  );
}

/**
 * In the river, someone adds a game they played, with its score, by picking its players from the draw:
 * for scores put in after the night. Its managers add any game. The players are the draw's places, as their holders
 * held them in that round. Back to the week's page, as a score comes back.
 */
export async function addSocialGame(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  const added = socialGameNotices.at(scorePage(formData, path));
  const round = wholeOrBlank(formData.get("round"));
  const court = wholeOrBlank(formData.get("court"));
  const side = (name: string) =>
    formData
      .getAll(name)
      .map((value) => wholeOrBlank(value))
      .filter((place): place is number => isPlace(place));
  const side1Games = gamesOf(formData.get("side1Games"));
  const side2Games = gamesOf(formData.get("side2Games"));
  if (side1Games === null || side2Games === null) refuse(added.on(400, "games"));
  if (!round || !court || Number.isNaN(round) || Number.isNaN(court)) refuse(added.on(400, "game"));

  const placesVersion = formData.get("placesVersion");
  await write(
    (api) =>
      api.POST("/socials/{socialId}/sessions/{date}/games", {
        params: { path },
        body: {
          round,
          court,
          side1: side("side1"),
          side2: side("side2"),
          side1Games,
          side2Games,
          // The draw's places as they were picked: a list changed since is a 409 `draw-changed`.
          placesVersion: typeof placesVersion === "string" && /^\d+$/.test(placesVersion) ? Number(placesVersion) : -1,
        },
      }),
    {
      // A 400 is a level score in the river, or a round, court or side that doesn't fit.
      refused: [
        added.on(400, side1Games === side2Games && inTheRiverForm(formData, court) ? "level" : "game"),
        ...MOVED_IN_DRAW.map((status) => added.on(status, "changed")),
      ],
      refreshRefused: true,
      land: added.done("added"),
    },
  );
}

/** Whether a game added is on a court of the river, by the form's count of its courts. */
const inTheRiverForm = (formData: FormData, court: number) => court <= Number(formData.get("riverCourts") ?? 0);
