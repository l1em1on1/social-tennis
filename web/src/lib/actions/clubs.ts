"use server";

import { clubHref, membersHref, membersView } from "@/lib/club";
import type { components } from "@/lib/api/schema";
import { isDay } from "@/lib/dates";
import { COURT_NUMBERS, COURT_SURFACES } from "@/lib/social";
import { ids, refuse, write, type Triage } from "@/lib/writes";
import type { Fallback } from "@/lib/writes/core";
import { claimNotices, linkNotices, levelNotices } from "@/words/members";
import { addNotices, closureNotices, courtNotices } from "@/words/manage-notices";

type Schemas = components["schemas"];

export async function turnOnJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

export async function resetJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.POST("/clubs/{clubId}/join-link/reset", { params: { path } }), { refresh: clubHref(path.clubId) });
}

export async function turnOffJoinLink(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/join-link", { params: { path } }), { refresh: clubHref(path.clubId) });
}

export async function setClubRatingSwitch(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const uses = formData.get("usesWorkedOutRating");
  if (!path || (uses !== "true" && uses !== "false")) return;
  await write((api) => api.PUT("/clubs/{clubId}/rating-switch", { params: { path }, body: { usesWorkedOutRating: uses === "true" } }), {
    refresh: clubHref(path.clubId),
  });
}

export async function setClubChallengeSwitch(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const lets = formData.get("letsChallengesCount");
  if (!path || (lets !== "true" && lets !== "false")) return;
  await write((api) => api.PUT("/clubs/{clubId}/challenge-switch", { params: { path }, body: { letsChallengesCount: lets === "true" } }), {
    refresh: clubHref(path.clubId),
  });
}

export async function approveClubMember(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/members/{playerId}/approval", { params: { path } }));
}

export async function removeClubMember(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/members/{playerId}", { params: { path } }));
}

/**
 * With a name, that Player is added now and the address's other Players come in
 * with it; a name the address already holds adds nobody new. Without one, the
 * email is pre-approved.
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
      land: add.done("invited"),
    });
  }
  await write((api) => api.POST("/clubs/{clubId}/players", { params: { path }, body: { name, email } }), {
    refused: add.on(400, "player"),
    // The Player's name as held: one the address had already keeps its own spelling.
    land: (player) => addNotices.at(`${page}?name=${encodeURIComponent(player.name)}`).done("added"),
  });
}

export async function grantLeagueManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

export async function removeLeagueManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/league-managers/{userId}", { params: { path } }));
}

export async function grantSocialManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

export async function removeSocialManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/social-managers/{userId}", { params: { path } }));
}

export async function grantCoachingManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  // 409: their last player left the Club meanwhile. The refreshed list shows that.
  await write((api) => api.PUT("/clubs/{clubId}/coaching-managers/{userId}", { params: { path } }));
}

export async function removeCoachingManagerRole(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/coaching-managers/{userId}", { params: { path } }));
}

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

export async function linkUnclaimedPlayer(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "playerId");
  const member = ids(formData, "memberId");
  const name = formData.get("name");
  if (!path || !member || typeof name !== "string") return;
  const page = membersHref(path.clubId);
  const link = linkNotices.at(page);
  await write((api) => api.POST("/clubs/{clubId}/unclaimed-players/{playerId}/link", { params: { path }, body: member }), {
    refresh: page,
    refused: [link.on(409), link.on(404, "gone")],
    land: linkNotices.at(`${page}?name=${encodeURIComponent(name)}`).done("linked"),
  });
}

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

const courtRefused = (clubId: string): Fallback => courtNotices.at(clubHref(clubId)).on(400, "invalid");

const backFromCourt = (clubId: string, number: number): Triage => ({
  refresh: clubHref(clubId),
  refused: [courtNotices.at(clubHref(clubId)).on(409), courtRefused(clubId)],
  land: courtNotices.at(`${clubHref(clubId)}?court=${number}`).done("saved"),
});

export async function addClubCourt(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  const court = courtFromForm(formData);
  if (!court) refuse(courtRefused(path.clubId));
  await write((api) => api.POST("/clubs/{clubId}/courts", { params: { path }, body: court }), backFromCourt(path.clubId, court.number));
}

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

function closureFromForm(formData: FormData): Schemas["AddCourtClosureRequest"] | null {
  const firstDay = formData.get("firstDay");
  const lastDay = formData.get("lastDay") || null;
  if (!isDay(firstDay) || (lastDay !== null && (!isDay(lastDay) || lastDay < firstDay))) return null;
  return { firstDay, lastDay };
}

function closureCourt<const K extends string>(formData: FormData, ...names: K[]): { path: Record<K, string>; number: string } | null {
  const path = ids(formData, ...names);
  const number = formData.get("number");
  return path && typeof number === "string" && /^\d{1,2}$/.test(number) ? { path, number } : null;
}

const closureRefused = (clubId: string): Fallback => closureNotices.at(clubHref(clubId)).on(400, "invalid");

const backFromClosure = (clubId: string, number: string, done: "saved" | "removed"): Triage => ({
  refresh: clubHref(clubId),
  refused: closureRefused(clubId),
  land: closureNotices.at(`${clubHref(clubId)}?court=${number}`).done(done),
});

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

/** One gone already (another manager removed it) changes nothing. */
export async function removeCourtClosure(formData: FormData): Promise<void> {
  const court = closureCourt(formData, "clubId", "courtId", "closureId");
  if (!court) return;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/courts/{courtId}/closures/{closureId}", { params: { path: court.path } }),
    backFromClosure(court.path.clubId, court.number, "removed"),
  );
}

export async function withdrawClubInvite(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "inviteId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/invites/{inviteId}", { params: { path } }));
}
