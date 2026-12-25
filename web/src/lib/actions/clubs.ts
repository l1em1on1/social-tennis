"use server";

import { clubHref, membersHref, membersView } from "@/lib/club";
import type { components } from "@/lib/api/schema";
import { isDay } from "@/lib/dates";
import { COURT_NUMBERS, COURT_SURFACES } from "@/lib/social";
import { ids, refuse, write, type Triage } from "@/lib/writes";
import type { Fallback } from "@/lib/writes/core";
import { claimNotices, levelNotices } from "@/app/(app)/manage/clubs/[clubId]/members/notices";
import { addNotices, closureNotices, courtNotices } from "@/app/(app)/manage/clubs/[clubId]/notices";

type Schemas = components["schemas"];

/** A manager turns on the Club's join link. One that's on already stays as it is. */
export async function turnOnJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Makes a new link, and the old one stops working. */
export async function resetJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.POST("/clubs/{clubId}/join-link/reset", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Nobody can ask to join until it's on again. */
export async function turnOffJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

/** Social draws and league starts read the rating worked out from results, or go back to each member's level. */
export async function setClubRatingSwitch(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const uses = formData.get("usesWorkedOutRating");
  if (!path || (uses !== "true" && uses !== "false")) return;
  await write((api) => api.PUT("/clubs/{clubId}/rating-switch", { params: { path }, body: { usesWorkedOutRating: uses === "true" } }), {
    refresh: clubHref(path.clubId),
  });
}

/** A manager lets in a Player who asked to join the Club. */
export async function approveClubMember(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/members/{playerId}/approval", { params: { path } }));
}

/** A Manager declines a request to join, or removes a member. */
export async function removeClubMember(formData: FormData): Promise<void> {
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
export async function addToClub(formData: FormData): Promise<void> {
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
export async function grantLeagueManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

/** A Club's manager takes the League manager role, and with it the Leagues they run, until it's given back. */
export async function removeLeagueManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

/** A Club's manager makes a member of it a Social manager, who runs the Socials they create or are given. */
export async function grantSocialManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

/** A Club's manager takes the Social manager role. A League manager role held beside it stays. */
export async function removeSocialManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

/**
 * A Club's manager gives a member a Level, on its Members page, and comes back
 * to the same view of it. It's that Club's own: who its Socials are for, 1 to 5
 * with 5 the strongest, or none, and where their Rating from results starts.
 */
export async function setLevel(formData: FormData): Promise<void> {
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

/**
 * A Club's manager gives one of its players from past results, held by no one, to the person, by email: a member from
 * now, theirs once they sign in with it, as adding someone by name and email is. Back on the Members page, naming them.
 */
export async function claimUnclaimedPlayer(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  const email = formData.get("email");
  const name = formData.get("name");
  const page = membersHref(path.clubId);
  const claim = claimNotices.at(page);
  const badEmail = claim.on(400, "email");
  if (typeof email !== "string" || typeof name !== "string") refuse(badEmail);
  await write((api) => api.POST("/clubs/{clubId}/unclaimed-players/{playerId}/claim", { params: { path }, body: { email } }), {
    refresh: page,
    refused: [badEmail, claim.on(409), claim.on(404, "gone")],
    land: claimNotices.at(`${page}?name=${encodeURIComponent(name)}`).done("claimed"),
  });
}

/** A court from its form: its number, surface and lights. Null if one isn't as the form offers. */
function courtFromForm(formData: FormData): Schemas["AddClubCourtRequest"] | null {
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
    surface: surface as Schemas["CourtSurface"],
    // An unticked box sends nothing.
    lights: formData.get("lights") === "on",
  };
}

/** A court's form refused: its values aren't ones the form offers, or the API's. */
const courtRefused = (clubId: string): Fallback => courtNotices.at(clubHref(clubId)).on(400, "invalid");

/** Back to its Club's page from a court's form: saved, or its number taken, or refused. */
const backFromCourt = (clubId: string, number: number): Triage => ({
  refresh: clubHref(clubId),
  refused: [courtNotices.at(clubHref(clubId)).on(409), courtRefused(clubId)],
  land: courtNotices.at(`${clubHref(clubId)}?court=${number}`).done("saved"),
});

/** A Club's manager adds one of its courts: its Socials can pick it from then on. */
export async function addClubCourt(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  const court = courtFromForm(formData);
  if (!court) refuse(courtRefused(path.clubId));
  await write((api) => api.POST("/clubs/{clubId}/courts", { params: { path }, body: court }), backFromCourt(path.clubId, court.number));
}

/** A Club's manager changes one of its courts: its number, surface and lights. */
export async function updateClubCourt(formData: FormData): Promise<void> {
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
function closureFromForm(formData: FormData): Schemas["AddCourtClosureRequest"] | null {
  const firstDay = formData.get("firstDay");
  const lastDay = formData.get("lastDay") || null;
  if (!isDay(firstDay) || (lastDay !== null && (!isDay(lastDay) || lastDay < firstDay))) return null;
  return { firstDay, lastDay };
}

/** A closure form's court: the path's ids, and the court's number, which the landing names. Null if either isn't one. */
function closureCourt<const K extends string>(formData: FormData, ...names: K[]): { path: Record<K, string>; number: string } | null {
  const path = ids(formData, ...names);
  const number = formData.get("number");
  return path && typeof number === "string" && /^\d{1,2}$/.test(number) ? { path, number } : null;
}

/** A closure's form refused: its days aren't ones the form offers, or the API's. */
const closureRefused = (clubId: string): Fallback => closureNotices.at(clubHref(clubId)).on(400, "invalid");

/** Back to its Club's page from a court's closure, naming the court: saved or removed, or refused. */
const backFromClosure = (clubId: string, number: string, done: "saved" | "removed"): Triage => ({
  refresh: clubHref(clubId),
  refused: closureRefused(clubId),
  land: closureNotices.at(`${clubHref(clubId)}?court=${number}`).done(done),
});

/**
 * A Club's manager closes one of its courts for some days, or until further notice. A heads-up for its Socials'
 * managers: their weeks still play on it.
 */
export async function addCourtClosure(formData: FormData): Promise<void> {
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
export async function updateCourtClosure(formData: FormData): Promise<void> {
  const court = closureCourt(formData, "clubId", "courtId", "closureId");
  if (!court) return;
  const body = closureFromForm(formData);
  if (!body) refuse(closureRefused(court.path.clubId));
  await write(
    (api) => api.PUT("/clubs/{clubId}/courts/{courtId}/closures/{closureId}", { params: { path: court.path }, body }),
    backFromClosure(court.path.clubId, court.number, "saved"),
  );
}

/** A Club's manager removes a court's closure: set by mistake, or called off. One gone already (another manager removed it) changes nothing. */
export async function removeCourtClosure(formData: FormData): Promise<void> {
  const court = closureCourt(formData, "clubId", "courtId", "closureId");
  if (!court) return;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/courts/{courtId}/closures/{closureId}", { params: { path: court.path } }),
    backFromClosure(court.path.clubId, court.number, "removed"),
  );
}

/** A Manager takes back an invite. Players it already let in stay members. */
export async function withdrawClubInvite(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "inviteId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/invites/{inviteId}", { params: { path } }));
}
