"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminHref } from "@/lib/admin-href";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { isJoinCode, joinPath, type NameFormPage } from "@/lib/join";
import { ACTING_PLAYER_COOKIE, cookieOptions, sessionCookie } from "@/lib/session";
import { getViewer } from "@/lib/viewer";
import { LEAGUE_TYPES, type LeagueStructure, type LeagueType, type StageLengthUnit } from "@/lib/league";
import { COURT_NUMBERS, COURT_SURFACES, SOCIAL_FORMATS, SOCIAL_SINGLES, isWeekDate, socialRefusal, type DrawAction } from "@/lib/social";
import { WEEKDAYS, hhmm, isTime } from "@/lib/times";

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
 * holder's: a Club manager gives it (#15), so a form here never sends one.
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
  if (typeof name !== "string" || !details) {
    redirect(`${page}?error=name`);
  }

  const api = await apiWithSession();
  const { response } = await api.POST("/players", { body: { name, ...details } });
  if (response.status === 400) {
    redirect(`${page}?error=name`);
  }
  // The login already holds as many Players as one may add (#109).
  if (response.status === 409) {
    redirect(`${page}?error=limit`);
  }
  if (!response.ok) {
    throw new Error(`POST /players failed with ${response.status}`);
  }
  // The header's "Playing as" lives in the layout, so every page is stale.
  revalidatePath("/", "layout");
  redirect(page);
}

/**
 * Change the Name and Gender of a Player this login holds. The API replaces
 * both, so the form sends both. Its Level is a Club manager's to give (#15).
 */
export async function updatePlayer(formData: FormData) {
  const playerId = formData.get("playerId");
  const name = formData.get("name");
  const details = playerDetails(formData);
  if (!isId(playerId) || typeof name !== "string" || !details) {
    redirect("/profiles?error=name");
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/players/{playerId}", {
    params: { path: { playerId } },
    body: { name, ...details },
  });
  if (response.status === 400) {
    redirect("/profiles?error=name");
  }
  if (!response.ok) {
    throw new Error(`PUT /players/${playerId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect("/profiles");
}

/**
 * One of this login's Players asks to join a Club through its join link
 * (#222, ADR-0032). A Manager approves it, unless the User's email was
 * pre-approved or the User is in the Club already: then they're in at once.
 * Pressing twice asks once: the API's PUT is idempotent.
 *
 * The Player comes from the form, not the
 * Acting Player cookie: the page may have been rendered for a Player since
 * switched away from in another tab, and the request must be for the one the
 * person saw. It is checked against the Players this login holds, as
 * `switchActingPlayer` does.
 */
export async function askToJoinClub(formData: FormData) {
  const code = formData.get("code");
  const playerId = formData.get("playerId");
  const viewer = await getViewer();
  if (!isJoinCode(code) || !isId(playerId) || !viewer.players.some((player) => player.id === playerId)) {
    return;
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/join-links/{code}/members/{playerId}", { params: { path: { code, playerId } } });
  // 404: the link was turned off or reset since the page loaded; the page now says so.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Asking to join through a link failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Manager turns a Club's join link on (#222). One that's on already stays as it is. */
export async function turnOnJoinLink(formData: FormData) {
  const clubId = formData.get("clubId");
  if (!isId(clubId)) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/join-link", { params: { path: { clubId } } });
  if (!response.ok) {
    throw new Error(`Turning on a join link failed with ${response.status}`);
  }
  revalidatePath("/manage");
}

/** A Manager resets a Club's join link: a new link, and the old one stops working (#222). */
export async function resetJoinLink(formData: FormData) {
  const clubId = formData.get("clubId");
  if (!isId(clubId)) return;

  const api = await apiWithSession();
  const { response } = await api.POST("/clubs/{clubId}/join-link/reset", { params: { path: { clubId } } });
  if (!response.ok) {
    throw new Error(`Resetting a join link failed with ${response.status}`);
  }
  revalidatePath("/manage");
}

/** A Manager turns a Club's join link off: nobody can ask to join until it's on again (#222). */
export async function turnOffJoinLink(formData: FormData) {
  const clubId = formData.get("clubId");
  if (!isId(clubId)) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/join-link", { params: { path: { clubId } } });
  if (!response.ok) {
    throw new Error(`Turning off a join link failed with ${response.status}`);
  }
  revalidatePath("/manage");
}

function clubAndPlayer(formData: FormData): { clubId: string; playerId: string } | null {
  const clubId = formData.get("clubId");
  const playerId = formData.get("playerId");
  return isId(clubId) && isId(playerId) ? { clubId, playerId } : null;
}

/** A Manager approves a request to join. The API refuses anyone who isn't one. */
export async function approveClubMember(formData: FormData) {
  const path = clubAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/members/{playerId}/approval", { params: { path } });
  // 404: another Manager declined it meanwhile. The refreshed list shows that.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Approving a club member failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Manager declines a request to join, or removes a member. */
export async function removeClubMember(formData: FormData) {
  const path = clubAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/members/{playerId}", { params: { path } });
  if (!response.ok) {
    throw new Error(`Removing a club member failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * A Manager lets someone into a Club by email, on Manage's "Add someone" form
 * (#224). With a name, that Player is added now (`POST …/players`), and the
 * address's other Players come in with it; a name the address already holds
 * adds nobody new. Without one, the email is pre-approved (`POST …/invites`):
 * its Players are in now, or once they sign in and save a name.
 */
export async function addToClub(formData: FormData) {
  const clubId = formData.get("clubId");
  const email = formData.get("email");
  const name = formData.get("name") ?? "";
  if (!isId(clubId) || typeof email !== "string" || typeof name !== "string") {
    redirect("/manage?error=email");
  }

  const api = await apiWithSession();
  const params = { params: { path: { clubId } } };
  if (name.trim() === "") {
    const { response } = await api.POST("/clubs/{clubId}/invites", { ...params, body: { email } });
    if (response.status === 400) {
      redirect("/manage?error=email");
    }
    if (!response.ok) {
      throw new Error(`Inviting to club ${clubId} failed with ${response.status}`);
    }
    revalidatePath("/", "layout");
    redirect(`/manage?invited=${encodeURIComponent(email.trim())}`);
  }

  const { data, response } = await api.POST("/clubs/{clubId}/players", { ...params, body: { name, email } });
  if (response.status === 400) {
    redirect("/manage?error=player");
  }
  if (!response.ok || !data) {
    throw new Error(`Adding a player to club ${clubId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  // The Player's name as held: one the address had already keeps its own spelling.
  redirect(`/manage?added=${encodeURIComponent(data.name)}`);
}

/** The Club and User a role form names, for a page that gives and takes League manager roles (#220). */
function clubAndUser(formData: FormData) {
  const clubId = formData.get("clubId");
  const userId = formData.get("userId");
  return isId(clubId) && isId(userId) ? { clubId, userId } : null;
}

/** A Club's manager lets a member of it create Leagues there (#220), and run those they create. */
export async function grantLeagueManagerRole(formData: FormData) {
  const path = clubAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/league-managers/{userId}", { params: { path } });
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  if (!response.ok && response.status !== 409 && response.status !== 404) {
    throw new Error(`Making a League manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Club's manager takes the League manager role (#220), and with it the Leagues they run, until it's given back (#341). */
export async function removeLeagueManagerRole(formData: FormData) {
  const path = clubAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/league-managers/{userId}", { params: { path } });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Removing a League manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Club's manager makes a member of it a Social manager (#15), who runs the Socials they create or are given. */
export async function grantSocialManagerRole(formData: FormData) {
  const path = clubAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/social-managers/{userId}", { params: { path } });
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  if (!response.ok && response.status !== 409 && response.status !== 404) {
    throw new Error(`Making a Social manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Club's manager takes the Social manager role (#15). A League manager role held beside it stays. */
export async function removeSocialManagerRole(formData: FormData) {
  const path = clubAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/social-managers/{userId}", { params: { path } });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Removing a Social manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** The API's range for a Rating (Player.MinRating to MaxRating), as a whole number. */
const RATING_PATTERN = /^[1-9][0-9]{0,4}$/;
const MAX_RATING = 10_000;

/**
 * A Club's manager gives a member a Level and a Rating (#15), on Manage. Level
 * is that Club's own (#340): it says who its Socials are for, 1 to 5 with 5 the
 * strongest, or none. Rating is the Player's, and evens out games. Each has its
 * own route, so the two go one after the other, the Rating only once the Level
 * is saved.
 */
export async function setLevelAndRating(formData: FormData) {
  const clubId = formData.get("clubId");
  const playerId = formData.get("playerId");
  const name = formData.get("name");
  const level = formData.get("level") ?? "";
  const rating = formData.get("rating");
  if (
    !isId(clubId) ||
    !isId(playerId) ||
    typeof name !== "string" ||
    typeof level !== "string" ||
    (level !== "" && !/^[1-5]$/.test(level)) ||
    typeof rating !== "string" ||
    !RATING_PATTERN.test(rating.trim()) ||
    Number(rating) > MAX_RATING
  ) {
    redirect("/manage?error=grading");
  }

  const api = await apiWithSession();
  const saved = async (call: Promise<{ response: Response }>) => {
    const { response } = await call;
    if (response.status === 400) {
      redirect("/manage?error=grading");
    }
    // 404: they left the Club meanwhile. Nothing (more) was saved, and the page says so.
    if (!response.ok && response.status !== 404) {
      throw new Error(`Saving a level and rating failed with ${response.status}`);
    }
    return response.ok;
  };
  const all =
    (await saved(
      api.PUT("/clubs/{clubId}/members/{playerId}/level", {
        params: { path: { clubId, playerId } },
        body: { level: level === "" ? null : Number(level) },
      }),
    )) && (await saved(api.PUT("/players/{playerId}/rating", { params: { path: { playerId } }, body: { rating: Number(rating.trim()) } })));
  revalidatePath("/manage");
  redirect(all ? `/manage?graded=${encodeURIComponent(name)}` : "/manage?error=gone");
}

/** A court from its form on Manage (#352): its number, surface and lights, and whether it's closed. Null if one isn't as the form offers. */
function courtFromForm(formData: FormData) {
  const clubId = formData.get("clubId");
  const number = formData.get("number");
  const surface = formData.get("surface");
  if (
    !isId(clubId) ||
    typeof number !== "string" ||
    !/^\d{1,2}$/.test(number.trim()) ||
    Number(number) < COURT_NUMBERS.min ||
    Number(number) > COURT_NUMBERS.max ||
    !COURT_SURFACES.some((offered) => offered === surface)
  ) {
    return null;
  }
  return {
    clubId,
    // Unticked boxes send nothing.
    court: { number: Number(number), surface: surface as (typeof COURT_SURFACES)[number], lights: formData.get("lights") === "on" },
    disabled: formData.get("disabled") === "on",
  };
}

/** Back to Manage from a court's form (#352): saved, its number taken, or refused. */
function backFromCourt(response: Response, number: number): never {
  if (response.status === 409) {
    redirect("/manage?error=court-taken");
  }
  if (response.status === 400) {
    redirect("/manage?error=court");
  }
  if (!response.ok) {
    throw new Error(`Saving a court failed with ${response.status}`);
  }
  revalidatePath("/manage");
  redirect(`/manage?court=${number}`);
}

/** A Club's manager adds one of its courts (#352): its Socials can pick it from then on. */
export async function addClubCourt(formData: FormData) {
  const form = courtFromForm(formData);
  if (!form) {
    redirect("/manage?error=court");
  }
  const api = await apiWithSession();
  const { response } = await api.POST("/clubs/{clubId}/courts", { params: { path: { clubId: form.clubId } }, body: form.court });
  backFromCourt(response, form.court.number);
}

/**
 * A Club's manager changes one of its courts (#352), or closes it while it can't be played on, or opens it again.
 * Closed, its Socials' weeks still to start play without it.
 */
export async function updateClubCourt(formData: FormData) {
  const form = courtFromForm(formData);
  const courtId = formData.get("courtId");
  if (!form || !isId(courtId)) {
    redirect("/manage?error=court");
  }
  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/courts/{courtId}", {
    params: { path: { clubId: form.clubId, courtId } },
    body: { ...form.court, disabled: form.disabled },
  });
  backFromCourt(response, form.court.number);
}

/** The League and User a form names, for who runs a League (#220). */
function leagueAndUser(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const userId = formData.get("userId");
  return isId(leagueId) && isId(userId) ? { leagueId, userId } : null;
}

/**
 * Someone who runs a League gives it to another to run beside them (#220, #341): a manager of its Club to anyone with a
 * player there, making them a League manager; its own managers to a League manager. A refusal goes back to the page by
 * its type: no player in the Club any more (`no-player-in-club`), or not a League manager (`not-a-league-manager`).
 * Otherwise back to the page without any message from before, as for a Social (#331 review).
 */
export async function assignLeagueManager(formData: FormData) {
  const path = leagueAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/leagues/{leagueId}/managers/{userId}", { params: { path } });
  if (response.status === 409) {
    redirect(
      `/manage/leagues/${path.leagueId}?error=${problemType(error) === "not-a-league-manager" ? "not-a-league-manager" : "not-in-club"}`,
    );
  }
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  if (!response.ok && response.status !== 404 && response.status !== 403) {
    throw new Error(`Assigning a League failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${path.leagueId}`);
}

/**
 * Someone who runs a League takes it from another who does (#220, #341). Its own managers can't take it from
 * themselves, and aren't offered it; a refusal (`self-removal`) says so all the same. Otherwise back to the page
 * without any message from before.
 */
export async function unassignLeagueManager(formData: FormData) {
  const path = leagueAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/leagues/{leagueId}/managers/{userId}", { params: { path } });
  if (response.status === 409) {
    redirect(`/manage/leagues/${path.leagueId}?error=self-removal`);
  }
  if (!response.ok && response.status !== 404 && response.status !== 403) {
    throw new Error(`Taking a League back failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${path.leagueId}`);
}

/** A Manager takes back an invite. Players it already let in stay members. */
export async function withdrawClubInvite(formData: FormData) {
  const clubId = formData.get("clubId");
  const inviteId = formData.get("inviteId");
  if (!isId(clubId) || !isId(inviteId)) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/invites/{inviteId}", {
    params: { path: { clubId, inviteId } },
  });
  if (!response.ok) {
    throw new Error(`Withdrawing a club invite failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * One of this login's Players leaves a Club, or takes back a request that is
 * still waiting. The Player is checked against the ones this login holds; the
 * API checks again.
 */
export async function leaveClub(formData: FormData) {
  const path = clubAndPlayer(formData);
  const viewer = await getViewer();
  if (!path || !viewer.players.some((player) => player.id === path.playerId)) {
    return;
  }

  const api = await apiWithSession();
  const { response } = await api.DELETE("/players/{playerId}/clubs/{clubId}", { params: { path } });
  if (!response.ok) {
    throw new Error(`Leaving club ${path.clubId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * The signed-in User turns their notifications on or off, on Profiles (#22). Answers whether it saved, for the switch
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

/** An Admin creates a Club. */
export async function createClub(formData: FormData) {
  const name = formData.get("name");
  if (typeof name !== "string") {
    redirect("/admin?error=name");
  }

  const api = await apiWithSession();
  const { response } = await api.POST("/clubs", { body: { name } });
  if (response.status === 400) {
    redirect("/admin?error=name");
  }
  if (!response.ok) {
    throw new Error(`POST /clubs failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect("/admin");
}

/** An Admin renames a Club. */
export async function renameClub(formData: FormData) {
  const clubId = formData.get("clubId");
  const name = formData.get("name");
  if (!isId(clubId) || typeof name !== "string") {
    redirect("/admin?error=name");
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}", { params: { path: { clubId } }, body: { name } });
  if (response.status === 400) {
    redirect("/admin?error=name");
  }
  if (!response.ok) {
    throw new Error(`PUT /clubs/${clubId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect("/admin");
}

/** An Admin makes a User a manager of a Club (#110). It takes effect on that User's next request. */
export async function makeClubManager(formData: FormData) {
  const userId = formData.get("userId");
  const clubId = formData.get("clubId");
  if (!isId(userId) || !isId(clubId)) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId, userId } } });
  if (!response.ok) {
    throw new Error(`Making a Club's manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** An Admin takes a User's role as manager of a Club (#110). */
export async function removeClubManager(formData: FormData) {
  const userId = formData.get("userId");
  const clubId = formData.get("clubId");
  if (!isId(userId) || !isId(clubId)) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/clubs/{clubId}/managers/{userId}", { params: { path: { clubId, userId } } });
  if (!response.ok) {
    throw new Error(`Removing a Club's manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** An Admin makes a User an Admin. It takes effect on that User's next request. */
export async function grantAdmin(formData: FormData) {
  const userId = formData.get("userId");
  if (!isId(userId)) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/users/{userId}/roles/{role}", { params: { path: { userId, role: "Admin" } } });
  if (!response.ok) {
    throw new Error(`Granting Admin failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** The search, Club and page of the Users list an Admin's form was on (#134, #245), to come back to with a refusal. */
function adminView(formData: FormData): { search: string; club: string; offset: number } {
  const search = formData.get("q");
  const club = formData.get("club");
  const offset = formData.get("offset");
  return {
    search: typeof search === "string" ? search.trim() : "",
    club: isId(club) ? club : "",
    offset: typeof offset === "string" ? Math.max(0, Number.parseInt(offset, 10) || 0) : 0,
  };
}

/**
 * An Admin takes the Admin role from a User. The API refuses (409) to remove it
 * from the last one or from one set in configuration; the page disables those
 * buttons, so a refusal means the list changed underneath it.
 */
export async function revokeAdmin(formData: FormData) {
  const userId = formData.get("userId");
  if (!isId(userId)) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/users/{userId}/roles/{role}", { params: { path: { userId, role: "Admin" } } });
  if (response.status === 409) {
    // Back to the search and page the Admin was on (#134), with the reason.
    redirect(
      adminHref({
        ...adminView(formData),
        error: "admin-kept",
      }),
    );
  }
  if (!response.ok) {
    throw new Error(`Removing Admin failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * An Admin deletes a User (#116, ADR-0024): their Players show as "Former
 * player" in results, and their sign-in ends. The API refuses (409) the
 * Admin's own account, an Admin by configuration and the last Admin; the page
 * offers none of those, so a refusal means the list changed underneath it.
 */
export async function deleteUser(formData: FormData) {
  const userId = formData.get("userId");
  if (!isId(userId)) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/users/{userId}", { params: { path: { userId } } });
  if (response.status === 409) {
    redirect(
      adminHref({
        ...adminView(formData),
        error: "user-kept",
      }),
    );
  }
  // 404: another Admin deleted them first. The refreshed list shows that.
  if (!response.ok && response.status !== 404) {
    throw new Error(`Deleting a user failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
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
  // The same Leagues choose how their Standings rank (#214); Foursomes always ranks by games won.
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
    // Subs (#11): the box is always on the form, so an unticked one, which sends nothing, means not allowed.
    substitutesAllowed: formData.get("substitutesAllowed") === "on",
  } as const;
}

/**
 * A Manager creates a League. A refusal comes back as the API's own messages,
 * which the setup page shows next to the fields they name.
 */
export async function createLeague(_previous: CreateLeagueState, formData: FormData): Promise<CreateLeagueState> {
  const clubId = formData.get("clubId");
  const league = leagueFromForm(formData);
  if (!isId(clubId) || !league) {
    return { errors: { form: ["Some of the choices weren't ones this form offers. Reload and try again."] } };
  }

  const api = await apiWithSession();
  const { data, error, response } = await api.POST("/clubs/{clubId}/leagues", {
    params: { path: { clubId } },
    body: league,
  });
  if (response.status === 400 && error && "errors" in error) {
    return { errors: (error.errors ?? {}) as Record<string, string[]> };
  }
  if (!data) {
    throw new Error(`Creating a league failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${data.id}?created=1`);
}

/** The setup form's last refusal, by the API's field names ("structure", "scoreFormat.gamesPerSet"…). */
export interface CreateLeagueState {
  errors: Record<string, string[]>;
}

function leagueAndPlayer(formData: FormData): { leagueId: string; playerId: string } | null {
  const leagueId = formData.get("leagueId");
  const playerId = formData.get("playerId");
  return isId(leagueId) && isId(playerId) ? { leagueId, playerId } : null;
}

/**
 * The refusals of asking to join that the Leagues page explains (#6): each
 * concerns the partner named, or the Player being named by someone else.
 * Anything else (asked already, already in) the refreshed page shows.
 */
const JOIN_REFUSALS = ["partner-in-a-team", "partner-in-a-request", "named-as-partner"] as const;
export type JoinRefusal = (typeof JOIN_REFUSALS)[number] | "partner-gone";

/**
 * A Player asks to join a League, alone or, in a doubles League, with the
 * partner picked by name (#6). The Player comes from the form and is checked
 * against this login's, as for `askToJoinClub`; the partner is checked by the API.
 * A refusal about the partner goes back to the page as `?error=`.
 */
export async function askToJoinLeague(formData: FormData) {
  const path = leagueAndPlayer(formData);
  const viewer = await getViewer();
  if (!path || !viewer.players.some((player) => player.id === path.playerId)) {
    return;
  }
  const partner = formData.get("partnerId");
  const partnerId = isId(partner) ? partner : undefined;
  if (partner !== null && partner !== "" && !partnerId) {
    return;
  }

  const api = await apiWithSession();
  const { error, response } = await api.POST("/leagues/{leagueId}/join-requests", {
    params: { path: { leagueId: path.leagueId } },
    body: { playerId: path.playerId, partnerId },
  });
  const refusal = (JOIN_REFUSALS as readonly string[]).find((type) => type === error?.type);
  if (refusal) {
    redirect(`/leagues?error=${refusal}`);
  }
  // A partner who has left the Club since the page loaded.
  if (response.status === 404 && partnerId) {
    redirect("/leagues?error=partner-gone");
  }
  if (!response.ok && response.status !== 409) {
    throw new Error(`Asking to join league ${path.leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * The Player who asked to join a League, or the partner they named, takes the
 * request back while it waits (#6). The API checks that this login holds one
 * of them. A 404 or 409 means it's gone or decided: the refreshed page shows that.
 */
export async function takeBackLeagueJoinRequest(formData: FormData) {
  const path = leagueAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/leagues/{leagueId}/join-requests/{playerId}", { params: { path } });
  if (!response.ok && response.status !== 404 && response.status !== 409) {
    throw new Error(`Taking back the request to join league ${path.leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * A Manager decides a Join Request, or adds a Club Player straight in. A 409
 * is a race (another Manager decided first, or the Player left the Club), and
 * goes back to the page as a message; a 404 means it's gone, which the
 * refreshed page shows. A pair that can't be approved because of the partner
 * (#6) gets its own message, so the Manager knows pressing again won't help.
 */
async function manageLeagueEntry(formData: FormData, kind: "approval" | "rejection" | "add" | "remove") {
  const path = leagueAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } =
    kind === "add"
      ? await api.PUT("/leagues/{leagueId}/participants/{playerId}", { params: { path } })
      : kind === "remove"
        ? await api.DELETE("/leagues/{leagueId}/participants/{playerId}", { params: { path } })
        : kind === "approval"
          ? await api.PUT("/leagues/{leagueId}/join-requests/{playerId}/approval", { params: { path } })
          : await api.PUT("/leagues/{leagueId}/join-requests/{playerId}/rejection", { params: { path } });
  if (response.status === 409) {
    const reason =
      error?.type === "already-in-a-team"
        ? "partner-paired"
        : error?.type === "partner-not-a-club-member"
          ? "partner-gone"
          : error?.type === "on-the-ladder"
            ? "on-the-ladder"
            : "conflict";
    redirect(`/manage/leagues/${path.leagueId}?error=${reason}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`League ${kind} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

export async function approveLeagueJoinRequest(formData: FormData) {
  await manageLeagueEntry(formData, "approval");
}

export async function rejectLeagueJoinRequest(formData: FormData) {
  await manageLeagueEntry(formData, "rejection");
}

export async function addLeagueParticipant(formData: FormData) {
  await manageLeagueEntry(formData, "add");
}

/** A Manager takes a Player out of a League before they play (#159): before the start, or off its ladder after it (#7). They may ask to join again. */
export async function removeLeagueParticipant(formData: FormData) {
  await manageLeagueEntry(formData, "remove");
}

/**
 * A Player asks to leave a running League (#21): their Team withdraws if a
 * Manager accepts. A 409 (asked already, already withdrawn, or no longer on
 * an open Stage's ladder) and a 404 need no message: the refreshed card shows
 * where things stand.
 */
export async function askToWithdraw(formData: FormData) {
  const path = leagueAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.POST("/leagues/{leagueId}/withdrawals", {
    params: { path: { leagueId: path.leagueId } },
    body: { playerId: path.playerId },
  });
  if (!response.ok && response.status !== 404 && response.status !== 409) {
    throw new Error(`Asking to leave league ${path.leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Player takes back their waiting request to leave (#21). A 404 means a Manager decided it first, which the refreshed card shows. */
export async function cancelWithdrawal(formData: FormData) {
  const path = leagueAndPlayer(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { response } = await api.DELETE("/leagues/{leagueId}/players/{playerId}/withdrawal", { params: { path } });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Taking back the request to leave league ${path.leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** Why a withdrawal didn't go through, for the League's Manager page (#21). */
export type WithdrawalRefusal = "withdrawal-decided" | "withdrawal-off-ladder";

function withdrawalRefusal(type: string | null | undefined): WithdrawalRefusal | null {
  return type === "already-decided" ? "withdrawal-decided" : type === "not-on-the-ladder" ? "withdrawal-off-ladder" : null;
}

/**
 * A Manager accepts or declines a request to leave (#21). `accept` must be
 * "true" or "false": a missing or mistyped one is dropped, never read as a
 * decline. A 409 goes back to the page as a message (another Manager decided
 * first, or the Stage has closed since); a 404 means it's gone.
 */
export async function decideWithdrawal(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const requestId = formData.get("requestId");
  const decision = formData.get("accept");
  if (!isId(leagueId) || !isId(requestId) || (decision !== "true" && decision !== "false")) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/leagues/{leagueId}/withdrawals/{requestId}", {
    params: { path: { leagueId, requestId } },
    body: { accept: decision === "true" },
  });
  if (response.status === 409) {
    redirect(`/manage/leagues/${leagueId}?error=${withdrawalRefusal(error?.type) ?? "conflict"}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Deciding a request to leave league ${leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * A Manager withdraws a Team straight away, with no request (#21). Already
 * withdrawn is what they wanted, so only a Team no longer on an open Stage's
 * ladder gets a message.
 */
export async function withdrawTeam(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const teamId = formData.get("teamId");
  if (!isId(leagueId) || !isId(teamId)) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/leagues/{leagueId}/teams/{teamId}/withdrawal", { params: { path: { leagueId, teamId } } });
  if (response.status === 409 && error?.type !== "already-withdrawn") {
    redirect(`/manage/leagues/${leagueId}?error=${withdrawalRefusal(error?.type) ?? "conflict"}`);
  }
  if (!response.ok && response.status !== 404 && response.status !== 409) {
    throw new Error(`Withdrawing team ${teamId} from league ${leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * Why a partner change didn't go through (#21 part 4): the API's types, kept as they are, and the form's own. Not
 * exported: a "use server" module exports only async functions. `PartnerMessages` words each one.
 */
const PARTNER_REFUSALS = [
  "not-doubles",
  "already-withdrawn",
  "not-on-the-ladder",
  "not-a-club-member",
  "in-a-team",
  "in-a-request",
  "already-in-game",
  "not-the-asker",
  "already-leaving",
  "substitutes-off",
  "last-stage",
  "pick",
  "invalid",
  "changed",
] as const;
export type PartnerRefusal = (typeof PARTNER_REFUSALS)[number];

const problemType = (error: unknown) =>
  error && typeof error === "object" && "type" in error && typeof error.type === "string" ? error.type : undefined;

/** Where a partner form goes back to: the League's Manager page, or its close screen. */
const partnerBack = (leagueId: string, returnTo: FormDataEntryValue | null) =>
  returnTo === "close" ? `/manage/leagues/${leagueId}/close` : `/manage/leagues/${leagueId}`;

/**
 * The League's Manager changes a doubles Team's partner (#21 part 4): `when` is "now", with the new partner, who plays
 * the Team's Games still to play, or "close", when the Player leaving goes at the close and the Team plays on with subs
 * until then. A refusal goes back as `partnerRefused`, by the API's type; a 404 (the Team or a Player went) reloads.
 */
export async function changePartner(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const teamId = formData.get("teamId");
  const leavingPlayerId = formData.get("leavingPlayerId");
  const newPlayerId = formData.get("newPlayerId");
  const when = formData.get("when");
  if (!isId(leagueId)) return;
  const back = partnerBack(leagueId, formData.get("returnTo"));
  if (!isId(teamId) || !isId(leavingPlayerId) || (when !== "now" && when !== "close")) {
    redirect(`${back}?partnerRefused=invalid`);
  }
  if (when === "now" && !isId(newPlayerId)) {
    redirect(`${back}?partnerRefused=pick`);
  }

  const api = await apiWithSession();
  const { error, response } =
    when === "now"
      ? await api.PUT("/leagues/{leagueId}/teams/{teamId}/partner", {
          params: { path: { leagueId, teamId } },
          body: { leavingPlayerId, newPlayerId: newPlayerId as string },
        })
      : await api.PUT("/leagues/{leagueId}/teams/{teamId}/leaving", {
          params: { path: { leagueId, teamId } },
          body: { playerId: leavingPlayerId },
        });
  if (response.status === 400) {
    redirect(`${back}?partnerRefused=invalid`);
  }
  if (response.status === 409) {
    const type = problemType(error);
    const known = (PARTNER_REFUSALS as readonly string[]).includes(type ?? "") ? type : "changed";
    redirect(`${back}?partnerRefused=${known}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Changing team ${teamId}'s partner in league ${leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${back}${response.ok ? `?partner=${when === "now" ? "swapped" : "leaving"}` : ""}`);
}

/**
 * The League's Manager takes back a partner leaving at the close (#21 part 4): they stay after all. Nothing to take
 * back (a 404: it was settled meanwhile) just reloads.
 */
export async function takeBackPartnerLeaving(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const teamId = formData.get("teamId");
  if (!isId(leagueId) || !isId(teamId)) return;
  const back = partnerBack(leagueId, formData.get("returnTo"));

  const api = await apiWithSession();
  const { response } = await api.DELETE("/leagues/{leagueId}/teams/{teamId}/leaving", { params: { path: { leagueId, teamId } } });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Taking back team ${teamId}'s partner leaving in league ${leagueId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${back}${response.ok ? "?partner=stays" : ""}`);
}

/**
 * A Manager makes a Team of two unpaired Players in a doubles League (#6). A
 * Player already paired, or no longer in the League, comes back as a conflict;
 * the same Player twice, as a bad pairing.
 */
export async function pairTeam(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const firstPlayerId = formData.get("firstPlayerId");
  const secondPlayerId = formData.get("secondPlayerId");
  if (!isId(leagueId)) return;
  if (!isId(firstPlayerId) || !isId(secondPlayerId) || firstPlayerId === secondPlayerId) {
    redirect(`/manage/leagues/${leagueId}?error=pair`);
  }

  const api = await apiWithSession();
  const { response } = await api.POST("/leagues/{leagueId}/teams", {
    params: { path: { leagueId } },
    body: { firstPlayerId, secondPlayerId },
  });
  if (response.status === 409) {
    redirect(`/manage/leagues/${leagueId}?error=conflict`);
  }
  if (response.status === 400) {
    redirect(`/manage/leagues/${leagueId}?error=pair`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`POST /leagues/${leagueId}/teams failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/** A Manager breaks up a doubles Team (#6): both Players stay in the League, unpaired. */
export async function unpairTeam(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const teamId = formData.get("teamId");
  if (!isId(leagueId) || !isId(teamId)) return;

  const api = await apiWithSession();
  const { error, response } = await api.DELETE("/leagues/{leagueId}/teams/{teamId}", {
    params: { path: { leagueId, teamId } },
  });
  if (response.status === 409) {
    redirect(`/manage/leagues/${leagueId}?error=${error?.type === "on-the-ladder" ? "on-the-ladder" : "conflict"}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`DELETE /leagues/${leagueId}/teams/${teamId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
}

/**
 * A Manager starts a Divisional League with the ladder they confirmed (#7):
 * `ladder` in order, top first, its Division sizes (ADR-0031), then who they
 * left out and who the start removes, as the Start screen showed them. If the League changed since, the
 * API refuses (`league-changed`) and the screen reloads with the new proposal.
 */
export async function startLeague(formData: FormData) {
  const leagueId = formData.get("leagueId");
  if (!isId(leagueId)) return;
  const ids = (field: string) => formData.getAll(field).filter(isId);

  const api = await apiWithSession();
  const { error, response } = await api.POST("/leagues/{leagueId}/start", {
    params: { path: { leagueId } },
    body: {
      ladder: ids("ladder"),
      divisions: formData.getAll("divisions").map(Number).filter(Number.isInteger),
      leftOut: ids("leftOut"),
      removed: ids("removed"),
    },
  });
  if (error?.type === "league-changed") {
    redirect(`/manage/leagues/${leagueId}/start?error=changed`);
  }
  if (response.status === 400) {
    redirect(`/manage/leagues/${leagueId}/start?error=ladder`);
  }
  // Already started (another Manager, another tab): the League's page shows it.
  if (!response.ok && response.status !== 409 && response.status !== 404) {
    throw new Error(`POST /leagues/${leagueId}/start failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${leagueId}${response.ok ? "?started=1" : ""}`);
}

/** A Manager renames a League (#153). Nothing else about it changes. */
export async function renameLeague(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const name = formData.get("name");
  if (!isId(leagueId)) return;
  if (typeof name !== "string") {
    redirect(`/manage/leagues/${leagueId}?error=name`);
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/leagues/{leagueId}", { params: { path: { leagueId } }, body: { name } });
  if (response.status === 400) {
    redirect(`/manage/leagues/${leagueId}?error=name`);
  }
  if (!response.ok) {
    throw new Error(`PUT /leagues/${leagueId} failed with ${response.status}`);
  }
  // Players' League lists and the Manage page show the name too.
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${leagueId}`);
}

/**
 * A League's Manager allows subs, or stops new ones (#11). Ones already named
 * still play. It changes at any time, even after the start.
 */
export async function setSubstitutesAllowed(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const allowed = formData.get("allowed");
  if (!isId(leagueId) || (allowed !== "true" && allowed !== "false")) return;

  const api = await apiWithSession();
  const { response } = await api.PUT("/leagues/{leagueId}/substitutes", {
    params: { path: { leagueId } },
    body: { allowed: allowed === "true" },
  });
  if (!response.ok) {
    throw new Error(`PUT /leagues/${leagueId}/substitutes failed with ${response.status}`);
  }
  // Its Games' Match screens offer a sub, or stop.
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${leagueId}?subs=${allowed === "true" ? "on" : "off"}`);
}

/** The score form's last refusal, by the API's field names ("playedOn", "sets", "sets[1]"…); "form" is the form's own. */
export interface SubmitScoreState {
  errors: Record<string, string[]>;
}

/** A whole number of up to `digits` digits from a form field, or null when it's blank or isn't one. */
function wholeNumber(value: FormDataEntryValue | null | undefined, digits = 3): number | null {
  return typeof value === "string" && new RegExp(`^\\d{1,${digits}}$`).test(value) ? Number(value) : null;
}

/** Where the Match screen explains a refusal it was sent back with (#38). */
const SCORE_REFUSALS: Record<string, string> = {
  "already-scored": "already-scored",
  "stage-closed": "stage-closed",
  "not-scored": "not-scored",
  "not-played": "not-played",
};

/**
 * A Score from the score form (#38): entered by a Player who played the Game,
 * corrected by one while the Stage is open, overridden by a Manager, or
 * recorded by a Manager for a Game nobody scored (#10). A
 * refusal of the Score itself comes back as the API's own messages, which the
 * form shows by the field they name. A Score changed since the form opened
 * reopens the form with it as it is now (ADR-0018); any other refusal sends
 * them back to the Match screen to see why.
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
  const api = await apiWithSession();
  const path = { params: { path: { gameId } } };
  const { error, response } =
    mode === "enter"
      ? await api.POST("/games/{gameId}/score", { ...path, body: { ...entry, playerId: playerId as string } })
      : mode === "correct"
        ? await api.PUT("/games/{gameId}/score", { ...path, body: { ...entry, playerId: playerId as string, version: version! } })
        : mode === "override"
          ? await api.PUT("/games/{gameId}/score/override", { ...path, body: { ...entry, version: version! } })
          : await api.POST("/games/{gameId}/score/record", { ...path, body: entry });
  if (response.status === 400 && error && "errors" in error) {
    return { errors: (error.errors ?? {}) as Record<string, string[]> };
  }
  const refusal = error && "type" in error && typeof error.type === "string" ? error.type : null;
  if (refusal === "score-changed") {
    redirect(`/games/${gameId}/score?changed=1`);
  }
  if (response.status === 403 || response.status === 409) {
    redirect(`/games/${gameId}?refused=${(refusal && SCORE_REFUSALS[refusal]) ?? "not-in-game"}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Saving the score of game ${gameId} failed with ${response.status}`);
  }
  // The ladder, the Leagues list and the Match screen all show it.
  revalidatePath("/", "layout");
  redirect(`/games/${gameId}${response.ok ? `?saved=${mode}` : ""}`);
}

/**
 * A Manager marks a Game not played, or undoes that (#10). The Match screen
 * it came from shows the result; a Game scored or a Stage closed meanwhile
 * comes back as the refusal it is.
 */
async function setPlayed(formData: FormData, played: boolean) {
  const gameId = formData.get("gameId");
  if (!isId(gameId)) return;

  const api = await apiWithSession();
  const path = { params: { path: { gameId } } };
  const { error, response } = played
    ? await api.DELETE("/games/{gameId}/not-played", path)
    : await api.PUT("/games/{gameId}/not-played", path);
  const refusal = error && "type" in error && typeof error.type === "string" ? SCORE_REFUSALS[error.type] : undefined;
  if (response.status === 409) {
    redirect(`/games/${gameId}?refused=${refusal ?? "stage-closed"}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Marking game ${gameId} ${played ? "played" : "not played"} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/games/${gameId}${response.ok ? `?saved=${played ? "unvoid" : "void"}` : ""}`);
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
 * A Manager closes the current Stage (#10) as the close screen showed it:
 * each Division's final order, the waiting Teams they ticked, and the next
 * Stage's dates. Dates the API refuses come back to the form; a close that no
 * longer matches the League (a score changed, a Team went) reloads the screen
 * and says so.
 */
export async function closeStage(_previous: CloseStageState, formData: FormData): Promise<CloseStageState> {
  const leagueId = formData.get("leagueId");
  const divisions = formData.getAll("division").map((value) => (typeof value === "string" && value ? value.split(",") : []));
  const joining = formData.getAll("joining").filter(isId);
  // Who takes each withdrawn Team's place (#21), as "withdrawnTeamId:replacementTeamId".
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

  const api = await apiWithSession();
  const { error, response } = await api.POST("/leagues/{leagueId}/close", {
    params: { path: { leagueId } },
    body: { divisions, joining, nextStartDate: date(start), nextEndDate: date(end), replacements },
  });
  if (response.status === 400 && error && "errors" in error) {
    return { errors: (error.errors ?? {}) as Record<string, string[]> };
  }
  const refusal = error && "type" in error && typeof error.type === "string" ? error.type : null;
  if (refusal === "standings-changed" || refusal === "league-changed") {
    // The dates don't depend on what changed: the reloaded screen keeps the ones typed (#217 review).
    const dates = [date(start) && `start=${date(start)}`, date(end) && `end=${date(end)}`].filter(Boolean).join("&");
    redirect(`/manage/leagues/${leagueId}/close?error=changed${dates ? `&${dates}` : ""}`);
  }
  if (refusal === "stage-queue-not-empty") {
    redirect(`/manage/leagues/${leagueId}/close?error=queue`);
  }
  // A doubles Team's partner leaves at this close (#21 part 4): the Manager names the new one, takes it back, or withdraws.
  if (refusal === "partner-leaving") {
    redirect(`/manage/leagues/${leagueId}/close?error=partner-leaving`);
  }
  if (!response.ok && response.status !== 404 && response.status !== 409) {
    throw new Error(`POST /leagues/${leagueId}/close failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${leagueId}${response.ok ? "?closed=1" : ""}`);
}

/** The move refusals the Manager's League page explains (#10), by the API's type. */
const MOVE_REFUSALS = ["team-has-results", "division-too-small", "not-on-the-ladder", "team-withdrawn", "stage-closed"] as const;

/**
 * A Manager moves a Team on the ladder to another Division mid-Stage (#10).
 * The League's page says what happened, or why it couldn't.
 */
export async function moveTeam(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const teamId = formData.get("teamId");
  const toDivision = Number(formData.get("toDivision"));
  if (!isId(leagueId)) return;
  if (!isId(teamId) || !Number.isInteger(toDivision) || toDivision < 1) {
    redirect(`/manage/leagues/${leagueId}?moveRefused=invalid`);
  }

  const api = await apiWithSession();
  const { error, response } = await api.POST("/leagues/{leagueId}/moves", {
    params: { path: { leagueId } },
    body: { teamId, toDivision },
  });
  if (response.status === 400) {
    redirect(`/manage/leagues/${leagueId}?moveRefused=invalid`);
  }
  if (response.status === 409) {
    const type = error && "type" in error && typeof error.type === "string" ? error.type : "";
    const known = (MOVE_REFUSALS as readonly string[]).includes(type) ? type : "changed";
    redirect(`/manage/leagues/${leagueId}?moveRefused=${known}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`POST /leagues/${leagueId}/moves failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/leagues/${leagueId}${response.ok ? `?moved=${teamId}` : ""}`);
}

/**
 * A Foursomes Player says who goes up, or down, of the Players level on games
 * in their Division (#14 part 3), as they settled it. The Player is the one
 * this login acts as, checked against the ones it holds; the API checks they
 * are in that Division. Back to where it was said: a Game, or the ladder.
 */
export async function markTie(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const playerId = formData.get("playerId");
  const gameId = formData.get("gameId");
  const teamId = formData.get("teamId");
  const place = formData.get("place");
  const division = Number(formData.get("division"));
  if (!isId(leagueId) || !isId(playerId) || (place !== "Up" && place !== "Down") || !Number.isInteger(division)) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;
  const back = isId(gameId) ? `/games/${gameId}` : `/leagues/${leagueId}`;
  if (!isId(teamId)) redirect(`${back}?tie=pick`);

  const api = await apiWithSession();
  const { response } = await api.PUT("/leagues/{leagueId}/tie-marks", {
    params: { path: { leagueId } },
    body: { playerId, division, place, teamId },
  });
  // 400: not one of those level there, or the one already going the other way.
  if (response.status === 400) {
    redirect(`${back}?tie=invalid`);
  }
  // A Score changed the tie, or the Stage closed, since the page loaded: it shows how things stand now.
  if (response.status === 403 || response.status === 409) {
    redirect(`${back}?tie=changed`);
  }
  if (!response.ok) {
    throw new Error(`PUT /leagues/${leagueId}/tie-marks failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${back}?tie=marked`);
}

/** A whole day as the API takes it: YYYY-MM-DD. */
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A "From – to" in the form (#276): both times, in order, as the API takes them; "invalid" otherwise. */
function windowOf(formData: FormData, name: string): { from: string; to: string } | "invalid" {
  const from = formData.get(`${name}-from`);
  const to = formData.get(`${name}-to`);
  // Both ends, the second after the first: the API says so too, but a refusal here keeps the rest of the form's work.
  return isTime(from) && isTime(to) && hhmm(from) < hhmm(to) ? { from: hhmm(from), to: hhmm(to) } : "invalid";
}

/**
 * A Player saves the days they're free in their League's current Stage (#9,
 * #276): every day ticked, each at the default time for its weekday, any
 * time, or its own window, replacing the last ones. A day not ticked isn't
 * free, whatever its row in the list still says; a day ticked with no row
 * (a new tick, without script) takes its default. The Player is the one this
 * login acts as, checked against the ones it holds; the API checks again. A
 * window without both times, or ending before it starts, saves nothing.
 */
export async function saveAvailability(formData: FormData) {
  const leagueId = formData.get("leagueId");
  const playerId = formData.get("playerId");
  if (!isId(leagueId) || !isId(playerId)) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;

  const days = [...new Set(formData.getAll("dates").filter(isDay))].map((date) => {
    const times = formData.get(`times-${date}`);
    if (times === "Window") {
      const window = windowOf(formData, `times-${date}`);
      return window === "invalid" ? ("invalid" as const) : { date, times: "Window" as const, ...window };
    }
    return { date, times: times === "AnyTime" ? ("AnyTime" as const) : ("Default" as const), from: null, to: null };
  });
  if (days.includes("invalid")) {
    redirect(`/leagues/${leagueId}/availability?saved=invalid`);
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/leagues/{leagueId}/players/{playerId}/availability", {
    params: { path: { leagueId, playerId } },
    body: { days: days.flatMap((day) => (day === "invalid" ? [] : [day])) },
  });
  // 400: a day the Stage no longer takes; 404/409: the Stage closed meanwhile. The page shows how things stand.
  if (response.status === 400 || response.status === 404 || response.status === 409) {
    redirect(`/leagues/${leagueId}/availability?saved=refused`);
  }
  if (!response.ok) {
    throw new Error(`PUT /leagues/${leagueId}/players/${playerId}/availability failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/leagues/${leagueId}/availability?saved=1`);
}

/**
 * A Player's default times (#276): for each weekday any time or a window,
 * the time a day they pick takes unless it has its own. The Player is one
 * this login holds; the API checks again. A window without both times, or
 * ending before it starts, saves nothing. Back to the page, and to the
 * League the Player came from, if any.
 */
export async function saveDefaultTimes(formData: FormData) {
  const playerId = formData.get("playerId");
  const leagueId = formData.get("leagueId");
  if (!isId(playerId)) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;
  const back = `/profiles/${playerId}/default-times${isId(leagueId) ? `?league=${leagueId}&` : "?"}`;

  const days = WEEKDAYS.flatMap((weekday) => {
    if (formData.get(`default-${weekday}`) !== "Window") return [];
    const window = windowOf(formData, `default-${weekday}`);
    return [window === "invalid" ? ("invalid" as const) : { weekday, ...window }];
  });
  if (days.includes("invalid")) {
    redirect(`${back}saved=invalid`);
  }

  const api = await apiWithSession();
  const { response } = await api.PUT("/players/{playerId}/default-times", {
    params: { path: { playerId } },
    body: { days: days.flatMap((day) => (day === "invalid" ? [] : [day])) },
  });
  if (!response.ok) {
    throw new Error(`PUT /players/${playerId}/default-times failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${back}saved=1`);
}

/**
 * A Player in a Game sets the Date its Players agreed with its start time
 * (#9, #276), and the Court note; an empty Date clears them. A Date needs a
 * time. The last change stands. Back to the Game, which says how it went.
 */
export async function arrangeGame(formData: FormData) {
  const gameId = formData.get("gameId");
  const playerId = formData.get("playerId");
  const date = formData.get("date");
  const startTime = formData.get("startTime");
  const court = formData.get("court");
  if (!isId(gameId) || !isId(playerId)) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;
  // Only an empty field clears the Date: anything else that isn't a day is refused, not taken as "none".
  if (typeof date === "string" && date.trim() !== "" && !isDay(date)) {
    redirect(`/games/${gameId}?refused=arrange-invalid`);
  }
  if (isDay(date) && !isTime(startTime)) {
    redirect(`/games/${gameId}?refused=arrange-time`);
  }

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/games/{gameId}/date", {
    params: { path: { gameId } },
    body: {
      playerId,
      date: isDay(date) ? date : null,
      startTime: isDay(date) && isTime(startTime) ? hhmm(startTime) : null,
      court: typeof court === "string" && court.trim() ? court : null,
    },
  });
  if (response.status === 400) {
    redirect(`/games/${gameId}?refused=arrange-invalid`);
  }
  if (response.status === 403 || response.status === 409) {
    const type = error && "type" in error && typeof error.type === "string" ? error.type : "not-in-game";
    // Its own wording on the Game: the Score's refusals with the same types talk about scores.
    redirect(`/games/${gameId}?refused=arrange-${encodeURIComponent(type)}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /games/${gameId}/date failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  // Clearing the date has its own message: nothing is agreed then (#318 review).
  redirect(`/games/${gameId}${response.ok ? `?saved=${isDay(date) ? "arranged" : "unarranged"}` : ""}`);
}

/** The Acting Player a sub form acts as (#11): one this login holds, or none when the League's manager acts. */
async function subActor(formData: FormData): Promise<string | null | undefined> {
  const playerId = formData.get("playerId");
  if (playerId === null || playerId === "") return null;
  if (!isId(playerId)) return undefined;
  const viewer = await getViewer();
  return viewer.players.some((player) => player.id === playerId) ? playerId : undefined;
}

/** Back to the Match screen with what the API refused, under its own `sub-` wording there. */
function refusedSub(gameId: string, error: unknown): never {
  const type = error && typeof error === "object" && "type" in error && typeof error.type === "string" ? error.type : "not-on-side";
  redirect(`/games/${gameId}?refused=sub-${encodeURIComponent(type)}`);
}

/**
 * A sub plays one Game for a regular Player who can't make it (#11): named,
 * or changed, by a Player on that Side or by the League's manager. It stands
 * at once. A refusal goes back to the Match screen, which says why.
 */
export async function nameSubstitute(formData: FormData) {
  const gameId = formData.get("gameId");
  const replacedPlayerId = formData.get("replacedPlayerId");
  const substituteId = formData.get("substituteId");
  if (!isId(gameId)) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;
  if (!isId(replacedPlayerId)) {
    redirect(`/games/${gameId}?refused=sub-who`);
  }
  if (!isId(substituteId)) {
    redirect(`/games/${gameId}?refused=sub-pick`);
  }

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/games/{gameId}/substitutes/{replacedPlayerId}", {
    params: { path: { gameId, replacedPlayerId } },
    body: { playerId, substituteId },
  });
  // 400: not an active member of the Club, by the time it reached the API.
  if (response.status === 400) {
    redirect(`/games/${gameId}?refused=sub-not-member`);
  }
  if (response.status === 403 || response.status === 409) {
    refusedSub(gameId, error);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /games/${gameId}/substitutes failed with ${response.status}`);
  }
  // Home's games, and the sub's own Home, change too.
  revalidatePath("/", "layout");
  redirect(`/games/${gameId}${response.ok ? "?saved=sub-named" : ""}`);
}

/** The regular Player plays their Game again (#11): their sub is taken out, even with subs turned off. */
export async function removeSubstitute(formData: FormData) {
  const gameId = formData.get("gameId");
  const replacedPlayerId = formData.get("replacedPlayerId");
  if (!isId(gameId) || !isId(replacedPlayerId)) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;

  const api = await apiWithSession();
  const { error, response } = await api.DELETE("/games/{gameId}/substitutes/{replacedPlayerId}", {
    params: { path: { gameId, replacedPlayerId }, query: playerId ? { playerId } : {} },
  });
  if (response.status === 403 || response.status === 409) {
    refusedSub(gameId, error);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`DELETE /games/${gameId}/substitutes failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/games/${gameId}${response.ok ? "?saved=sub-removed" : ""}`);
}

/** A Social form's last refusal (#15), by the API's field names ("name", "roundMinutes", "riverStart"…); "form" is the form's own. */
export interface SocialFormState {
  errors: Record<string, string[]>;
}

/** The formats and singles the form offers, as `lib/social.ts` lists them. */
const FORMATS = SOCIAL_FORMATS.map((option) => option.value);
const SINGLES = SOCIAL_SINGLES.map((option) => option.value);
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
 * What a week can set for itself (#15), from a Social's or a week's form: its times, courts (#352),
 * format with the river's round-1 start (only for the river), and singles. Null if a value isn't one the form offers.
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
    // The courts picked (#352), in the form's order, the top court first. The API refuses none, or one that isn't the Club's.
    courtIds: formData.getAll("courtIds").filter(isId),
    format,
    // Only the river draws round 1 on its own: a start left from a format picked before is dropped.
    riverStart: river ? (riverStart as "ByLevel" | "AtRandom") : null,
    singles,
  };
}

/** A Social's settings from its form (#15): the week's, and its name, round, limits and Keep scores. */
function socialSettingsFromForm(formData: FormData) {
  const week = weekSettingsFromForm(formData);
  const name = formData.get("name");
  const gender = formData.get("gender") ?? "";
  if (!week || typeof name !== "string" || (gender !== "" && gender !== "Female" && gender !== "Male")) {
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
  };
}

/** The API's 400 as the form shows it: its messages by field. A number that wasn't one is the API's to word too. */
function socialFormErrors(error: unknown): SocialFormState | null {
  return error && typeof error === "object" && "errors" in error && error.errors && typeof error.errors === "object"
    ? { errors: error.errors as Record<string, string[]> }
    : null;
}

/**
 * A Club's manager, or a Social manager there, creates a Social (#15). It runs weekly from the first date on its
 * weekday still to come, and that week is open for replies at once. A refusal comes back as the API's own messages,
 * which the form shows beside the fields they name.
 */
export async function createSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const clubId = formData.get("clubId");
  const weekday = formData.get("weekday");
  const settings = socialSettingsFromForm(formData);
  if (!isId(clubId) || !settings || !offered(WEEKDAYS, weekday)) {
    return NOT_OFFERED;
  }

  const api = await apiWithSession();
  const { data, error, response } = await api.POST("/clubs/{clubId}/socials", {
    params: { path: { clubId } },
    body: { ...settings, weekday },
  });
  if (response.status === 400) {
    return socialFormErrors(error) ?? NOT_OFFERED;
  }
  if (!data) {
    throw new Error(`Creating a social failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/socials/${data.id}?created=1`);
}

/**
 * Its manager changes a Social's settings (#15): they reach every week not started yet, except what a week changed
 * for itself. Its weekday stays. A refusal comes back beside the fields, or, once it has ended, on top of the form.
 */
export async function updateSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const socialId = formData.get("socialId");
  const settings = socialSettingsFromForm(formData);
  if (!isId(socialId) || !settings) {
    return NOT_OFFERED;
  }

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}", { params: { path: { socialId } }, body: settings });
  if (response.status === 400) {
    return socialFormErrors(error) ?? NOT_OFFERED;
  }
  if (response.status === 409) {
    return { errors: { form: [socialRefusal(problemType(error)).description] } };
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /socials/${socialId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/socials/${socialId}${response.ok ? "?saved=1" : ""}`);
}

/** The Social and week a form names (#15): a week is its date. */
function socialAndWeek(formData: FormData): { socialId: string; date: string } | null {
  const socialId = formData.get("socialId");
  const date = formData.get("date");
  return isId(socialId) && isWeekDate(date) ? { socialId, date } : null;
}

const weekPage = ({ socialId, date }: { socialId: string; date: string }) => `/manage/socials/${socialId}/weeks/${date}`;

/**
 * Its manager changes one week of a Social, for that week alone (#15): its times, courts, format, singles and note,
 * until it starts. What's set back to the Social's follows the Social again.
 */
export async function updateSocialWeek(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = socialAndWeek(formData);
  const settings = weekSettingsFromForm(formData);
  const note = formData.get("note") ?? "";
  if (!path || !settings || typeof note !== "string") {
    return NOT_OFFERED;
  }

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}", {
    params: { path },
    body: { ...settings, note: note.trim() === "" ? null : note },
  });
  if (response.status === 400) {
    return socialFormErrors(error) ?? NOT_OFFERED;
  }
  if (response.status === 409) {
    return { errors: { form: [socialRefusal(problemType(error)).description] } };
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /socials/${path.socialId}/sessions/${path.date} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${weekPage(path)}${response.ok ? "?saved=1" : ""}`);
}

/** Its manager ends a Social (#15): the weeks not started go, with their lists. There's no undoing it. */
export async function endSocial(formData: FormData) {
  const socialId = formData.get("socialId");
  if (!isId(socialId)) return;

  const api = await apiWithSession();
  const { response } = await api.POST("/socials/{socialId}/end", { params: { path: { socialId } } });
  if (!response.ok && response.status !== 404) {
    throw new Error(`POST /socials/${socialId}/end failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/socials/${socialId}${response.ok ? "?ended=1" : ""}`);
}

/** The Social and User a form names, for who runs a Social (#15). */
function socialAndUser(formData: FormData) {
  const socialId = formData.get("socialId");
  const userId = formData.get("userId");
  return isId(socialId) && isId(userId) ? { socialId, userId } : null;
}

/**
 * Someone who runs a Social gives it to a Social manager of its Club (#15, #341), who runs it beside them: a manager of
 * the Club, or one of its own managers. One who isn't a Social manager any more is refused (`not-a-social-manager`),
 * and the page says so; once one is given, back to the page without that message (#331 review).
 */
export async function assignSocialManager(formData: FormData) {
  const path = socialAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/managers/{userId}", { params: { path } });
  if (response.status === 409) {
    redirect(`/manage/socials/${path.socialId}?refused=${encodeURIComponent(problemType(error) ?? "")}`);
  }
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  if (!response.ok && response.status !== 404 && response.status !== 403) {
    throw new Error(`Giving social ${path.socialId} to a manager failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/socials/${path.socialId}`);
}

/**
 * Someone who runs a Social takes it from another who does (#15, #341). The Club's managers still run it. Its own
 * managers can't take it from themselves, and aren't offered it; a refusal (`self-removal`) says so all the same.
 * Otherwise back to the page without any message from before (#331 review).
 */
export async function unassignSocialManager(formData: FormData) {
  const path = socialAndUser(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } = await api.DELETE("/socials/{socialId}/managers/{userId}", { params: { path } });
  if (response.status === 409) {
    redirect(`/manage/socials/${path.socialId}?refused=${encodeURIComponent(problemType(error) ?? "")}`);
  }
  if (!response.ok && response.status !== 404 && response.status !== 403) {
    throw new Error(`Taking social ${path.socialId} back failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`/manage/socials/${path.socialId}`);
}

/**
 * A week's open, cancel and bring back (#15), until it starts: each back to the week's page, which says what
 * happened, or why not by the API's 409 type.
 */
async function changeWeek(formData: FormData, change: "opened" | "cancelled" | "back") {
  const path = socialAndWeek(formData);
  if (!path) return;

  const api = await apiWithSession();
  const params = { params: { path } };
  const { error, response } =
    change === "opened"
      ? await api.PUT("/socials/{socialId}/sessions/{date}/open", params)
      : change === "cancelled"
        ? await api.PUT("/socials/{socialId}/sessions/{date}/cancelled", params)
        : await api.DELETE("/socials/{socialId}/sessions/{date}/cancelled", params);
  if (response.status === 409) {
    redirect(`${weekPage(path)}?refused=${encodeURIComponent(problemType(error) ?? "")}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Changing week ${path.date} of social ${path.socialId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${weekPage(path)}${response.ok ? `?done=${change}` : ""}`);
}

/** Its manager opens a week early (#15): it takes replies from now until it starts, and its list can change until it ends (#120). */
export async function openSocialWeek(formData: FormData) {
  await changeWeek(formData, "opened");
}

/** Its manager cancels a week (#15). It counts as ended, so the week after it opens when the last one played ends. */
export async function cancelSocialWeek(formData: FormData) {
  await changeWeek(formData, "cancelled");
}

/** Its manager brings a cancelled week back (#15), list and all, as it was. */
export async function uncancelSocialWeek(formData: FormData) {
  await changeWeek(formData, "back");
}

/**
 * Its manager puts a week's list in a new order (#15), as the League start orders its ladder (#7): every In, by
 * their id on the list, top first. Called on each move, from the list's up and down buttons. The page refreshes with
 * the order as saved, and the answer is "saved"; if the list changed meanwhile (`list-changed`), or the week can't
 * change now, it reloads saying why.
 */
export async function reorderSocialList(socialId: string, date: string, order: string[]): Promise<"saved" | undefined> {
  if (!isId(socialId) || !isWeekDate(date) || !Array.isArray(order) || !order.every(isId)) return;
  const path = { socialId, date };

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/list", { params: { path }, body: { order } });
  // 400: an id twice, from a page out of date: the list changed under it.
  if (response.status === 400 || response.status === 409) {
    redirect(`${weekPage(path)}?refused=${encodeURIComponent(response.status === 400 ? "list-changed" : (problemType(error) ?? ""))}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /socials/${socialId}/sessions/${date}/list failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  return response.ok ? "saved" : undefined;
}

/** Back to the week's page after a change to its list (#15): what changed, by name, or why it didn't. */
function backFromList(path: { socialId: string; date: string }, response: Response, error: unknown, done: string): never {
  if (response.status === 409) {
    redirect(`${weekPage(path)}?refused=${encodeURIComponent(problemType(error) ?? "")}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Changing the list of week ${path.date} of social ${path.socialId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${weekPage(path)}${response.ok ? done : ""}`);
}

/** Its manager adds a member to a week's list (#15), In at the end, whatever the Social's limits. */
export async function addPlayerToSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  const playerId = formData.get("playerId");
  if (!path) return;
  if (!isId(playerId)) {
    redirect(`${weekPage(path)}?refused=pick`);
  }

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
    params: { path: { ...path, playerId } },
  });
  // The page names them from its list: a member's name isn't on the form.
  backFromList(path, response, error, `?added=${playerId}`);
}

/** Its manager adds a guest to a week's list (#15): someone with no account, by name, In at the end, Rating 1 unless given. */
export async function addGuestToSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  const name = formData.get("name");
  const rating = wholeOrBlank(formData.get("rating"));
  if (!path) return;
  if (typeof name !== "string" || Number.isNaN(rating)) {
    redirect(`${weekPage(path)}?refused=guest`);
  }

  const api = await apiWithSession();
  const { error, response } = await api.POST("/socials/{socialId}/sessions/{date}/list/guests", {
    params: { path },
    body: { name, rating },
  });
  if (response.status === 400) {
    redirect(`${weekPage(path)}?refused=guest`);
  }
  backFromList(path, response, error, `?guest=${encodeURIComponent(name.trim())}`);
}

/** A week's page for members (#15), where they reply. */
const memberWeekPage = ({ socialId, date }: { socialId: string; date: string }) => `/socials/${socialId}/weeks/${date}`;

/**
 * A member replies to a week of a Social for one of their Players (#15): In, Maybe or Out, with "Happy to play
 * singles" where the week allows singles; Out sends no tick, since it clears it. The Player is one this login holds;
 * the API checks again, and the limits. Back to the week's page, which shows where they stand, or why the reply didn't
 * save, by the API's 409 type. A 400 (the week dropped singles meanwhile) reloads it as it is now.
 */
export async function replyToSocialWeek(formData: FormData) {
  const path = socialAndWeek(formData);
  const playerId = formData.get("playerId");
  const answer = formData.get("answer");
  if (!path || !isId(playerId) || (answer !== "In" && answer !== "Maybe" && answer !== "Out")) return;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/replies/{playerId}", {
    params: { path: { ...path, playerId } },
    body: { answer, happyToPlaySingles: answer !== "Out" && formData.get("happyToPlaySingles") === "on" },
  });
  if (response.status === 400 || response.status === 409) {
    const type = response.status === 400 ? "reply" : (problemType(error) ?? "");
    redirect(`${memberWeekPage(path)}?refused=${encodeURIComponent(type)}&player=${playerId}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`PUT /socials/${path.socialId}/sessions/${path.date}/replies/${playerId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${memberWeekPage(path)}${response.ok ? `?replied=${playerId}` : ""}`);
}

/**
 * Its manager takes anyone off a week's list (#15), on the night too (#120): the rest keep their order, and a Player may
 * reply again while the week takes replies, until it starts.
 */
export async function removeFromSocialList(formData: FormData) {
  const path = socialAndWeek(formData);
  const entryId = formData.get("entryId");
  const name = formData.get("name");
  if (!path || !isId(entryId)) return;

  const api = await apiWithSession();
  const { error, response } = await api.DELETE("/socials/{socialId}/sessions/{date}/list/{entryId}", {
    params: { path: { ...path, entryId } },
  });
  backFromList(path, response, error, typeof name === "string" ? `?removed=${encodeURIComponent(name)}` : "");
}

/**
 * Back to the week's page after its manager made the draw, or took it away (#16): what happened, or why not, by the
 * API's 409 type and what was tried, since a type means a different thing for each (`drawRefusal`).
 */
function backFromDraw(
  path: { socialId: string; date: string },
  response: Response,
  error: unknown,
  action: DrawAction,
  done: string,
): never {
  if (response.status === 409) {
    redirect(`${weekPage(path)}?refused=${encodeURIComponent(problemType(error) ?? "")}&draw=${action}`);
  }
  if (!response.ok && response.status !== 404) {
    throw new Error(`Changing the draw of week ${path.date} of social ${path.socialId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${weekPage(path)}${response.ok ? `?done=${done}` : ""}`);
}

/**
 * Its manager makes a week's draw (#16), or makes it again, from the list's places as they are, while the week is
 * open, until it starts. Made again, it starts over from the list: names swapped in the draw go back.
 */
export async function makeSocialDraw(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/draw", { params: { path } });
  backFromDraw(path, response, error, "make", formData.get("again") === "1" ? "redrawn" : "drawn");
}

/** Its manager takes a week's draw away (#16), in the same window as making it. The list stays as it is. */
export async function removeSocialDraw(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;

  const api = await apiWithSession();
  const { error, response } = await api.DELETE("/socials/{socialId}/sessions/{date}/draw", { params: { path } });
  backFromDraw(path, response, error, "remove", "undrawn");
}

/** What a change to the draw from its names comes back as: saved, or refused by this type. */
export type DrawChanged = "saved" | { refused: string } | undefined;

/**
 * After a change to the draw from its names (#16), called from the tap that makes it, as the list's moves are: the
 * page refreshes with the draw as it is now, and the answer is "saved", or the refusal's type, which the draw shows
 * the page with, having taken back what it said it did. A place or round the draw no longer has (a 400 or 404: made
 * again under the page) is things having moved.
 */
async function savedInDraw(path: { socialId: string; date: string }, response: Response, error: unknown): Promise<DrawChanged> {
  if (response.status !== 400 && response.status !== 404 && response.status !== 409 && !response.ok) {
    throw new Error(`Changing the draw of week ${path.date} of social ${path.socialId} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  if (response.ok) return "saved";
  return { refused: response.status === 409 ? (problemType(error) ?? "") : "draw-changed" };
}

const isPlace = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;

/** Its manager swaps two places in one round of a week's draw (#16), until the week ends: on any court, empty or not. */
export async function swapInSocialDraw(socialId: string, date: string, round: number, first: number, second: number): Promise<DrawChanged> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(round) || !isPlace(first) || !isPlace(second) || first === second) return;
  const path = { socialId, date };

  const api = await apiWithSession();
  const { error, response } = await api.POST("/socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps", {
    params: { path: { ...path, round } },
    body: { first, second },
  });
  return savedInDraw(path, response, error);
}

/**
 * Its manager gives someone waiting a place in a week's draw (#16), for every round, until the week ends. Whoever held
 * it waits instead: the two swap places on the list too.
 */
export async function giveSocialDrawPlace(socialId: string, date: string, place: number, entryId: string): Promise<DrawChanged> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(place) || !isId(entryId)) return;
  const path = { socialId, date };

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/draw/places/{place}", {
    params: { path: { ...path, place } },
    body: { entryId },
  });
  return savedInDraw(path, response, error);
}

/** Games a side won, from a form's number box: a whole number from 0 to 99, or null. */
function gamesOf(value: FormDataEntryValue | null): number | null {
  return typeof value === "string" && /^\d{1,2}$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** The week's page a score came from (#16, PR 7): its managers', or its members'. */
const scorePage = (formData: FormData, path: { socialId: string; date: string }) =>
  formData.get("from") === "manage" ? weekPage(path) : memberWeekPage(path);

/**
 * Back to the week's page after a score, or a game added (#16, PR 7): what went in, or why not, by the API's type; a
 * 400 is a level score in the river or games out of range (`level`, `games`), or for a game added, a round, court or
 * side that doesn't fit (`game`). A game the draw no longer has (a 404) is things having moved.
 */
function backFromScore(page: string, response: Response, error: unknown, refused400: string, done: string, what: string): never {
  if (response.status === 400 || response.status === 403 || response.status === 404 || response.status === 409) {
    const type = response.status === 400 ? refused400 : response.status === 404 ? "gone" : (problemType(error) ?? "");
    revalidatePath("/", "layout");
    redirect(`${page}?refused=${encodeURIComponent(type)}&${what}`);
  }
  if (!response.ok) {
    throw new Error(`A score on ${page} failed with ${response.status}`);
  }
  revalidatePath("/", "layout");
  redirect(`${page}?${done}`);
}

/**
 * Someone in a game, or whoever runs the Social, puts its score in (#16, PR 7): the games each side won, during or after
 * the session, where the week keeps scores. It's final at once; correcting it sends the version it was read with
 * (ADR-0018), so two at once can't overwrite each other unseen.
 */
export async function scoreSocialGame(formData: FormData) {
  const path = socialAndWeek(formData);
  const gameId = formData.get("gameId");
  if (!path || !isId(gameId)) return;
  const page = scorePage(formData, path);
  const side1 = gamesOf(formData.get("side1"));
  const side2 = gamesOf(formData.get("side2"));
  if (side1 === null || side2 === null) {
    redirect(`${page}?refused=games&score=${gameId}`);
  }
  const version = formData.get("version");

  const api = await apiWithSession();
  const { error, response } = await api.PUT("/socials/{socialId}/sessions/{date}/games/{gameId}/score", {
    params: { path: { ...path, gameId } },
    body: { side1, side2, version: typeof version === "string" && /^\d+$/.test(version) ? Number(version) : null },
  });
  backFromScore(page, response, error, side1 === side2 ? "level" : "games", `scored=${gameId}`, `score=${gameId}`);
}

/**
 * In the river, someone adds a game they played, with its score, by picking its players from the draw (#16, PR 7):
 * for scores put in after the night. Its managers add any game. The players are the draw's places, as their holders
 * held them in that round.
 */
export async function addSocialGame(formData: FormData) {
  const path = socialAndWeek(formData);
  if (!path) return;
  const page = scorePage(formData, path);
  const round = wholeOrBlank(formData.get("round"));
  const court = wholeOrBlank(formData.get("court"));
  const side = (name: string) =>
    formData
      .getAll(name)
      .map((value) => wholeOrBlank(value))
      .filter((place): place is number => isPlace(place));
  const side1Games = gamesOf(formData.get("side1Games"));
  const side2Games = gamesOf(formData.get("side2Games"));
  if (!round || !court || Number.isNaN(round) || Number.isNaN(court) || side1Games === null || side2Games === null) {
    redirect(`${page}?refused=${side1Games === null || side2Games === null ? "games" : "game"}&game=added`);
  }

  const placesVersion = formData.get("placesVersion");

  const api = await apiWithSession();
  const { error, response } = await api.POST("/socials/{socialId}/sessions/{date}/games", {
    params: { path },
    body: {
      round,
      court,
      side1: side("side1"),
      side2: side("side2"),
      side1Games,
      side2Games,
      // The draw's places as they were picked (#349 review): a list changed since is a 409 `draw-changed`.
      placesVersion: typeof placesVersion === "string" && /^\d+$/.test(placesVersion) ? Number(placesVersion) : -1,
    },
  });
  const refused = side1Games === side2Games && inTheRiverForm(formData, court) ? "level" : "game";
  backFromScore(page, response, error, refused, "added=game", "game=added");
}

/** Whether a game added is on a court of the river, by the form's count of its courts. */
const inTheRiverForm = (formData: FormData, court: number) => court <= Number(formData.get("riverCourts") ?? 0);
