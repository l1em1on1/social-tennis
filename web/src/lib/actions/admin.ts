"use server";

import { competitionNotices } from "@/words/delete-competition";
import { clubHref } from "@/lib/club";
import { adminHref } from "@/lib/admin-href";
import { isId } from "@/lib/ids";
import { ids, refuse, write, type Triage } from "@/lib/writes";
import { admissionNotices, clubNotices, removalNotices, roleNotices } from "@/app/(app)/admin/notices";

const clubNameRefused = clubNotices.at("/admin").on(400, "name");

export async function createClub(formData: FormData): Promise<void> {
  const name = formData.get("name");
  if (typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.POST("/clubs", { body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

export async function renameClub(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const name = formData.get("name");
  if (!path || typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.PUT("/clubs/{clubId}", { params: { path }, body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

export async function recalculateRatings(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  await write((api) => api.POST("/clubs/{clubId}/recalculate-ratings", { params: { path } }), {
    refused: clubNotices.at("/admin").on(404, "gone"),
    land: clubNotices.at("/admin").done("ratings"),
  });
}

export async function addAccountToClub(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const email = formData.get("email");
  const back = admissionNotices.at(adminPage(formData));
  if (!path || typeof email !== "string") refuse(back.on(400, "invalid"));
  await write((api) => api.POST("/clubs/{clubId}/invites", { params: { path }, body: { email } }), {
    refused: [back.on(400, "invalid"), back.on(404, "invalid")],
    land: back.done("admitted"),
  });
}

export async function makeClubManager(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

export async function removeClubManager(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

export async function grantAdmin(formData: FormData): Promise<void> {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.PUT("/users/{userId}/roles/{role}", { params: { path: { ...path, role: "Admin" } } }));
}

function adminPage(formData: FormData): string {
  const search = formData.get("q");
  const club = formData.get("club");
  const offset = formData.get("offset");
  return adminHref({
    search: typeof search === "string" ? search.trim() : "",
    club: isId(club) ? club : "",
    all: formData.get("all") === "1",
    offset: typeof offset === "string" ? Math.max(0, Number.parseInt(offset, 10) || 0) : 0,
  });
}

/**
 * The page disables the buttons the API would refuse, so a refusal means the
 * list changed underneath it.
 */
export async function revokeAdmin(formData: FormData): Promise<void> {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.DELETE("/users/{userId}/roles/{role}", { params: { path: { ...path, role: "Admin" } } }), {
    refused: roleNotices.at(adminPage(formData)).on(409, "admin-kept"),
  });
}

/**
 * The page offers no button the API would refuse, so a refusal means the list
 * changed underneath it (ADR-0024).
 */
export async function deleteUser(formData: FormData): Promise<void> {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.DELETE("/users/{userId}", { params: { path } }), {
    // The API's type, or the same words for any other 409.
    refused: removalNotices.at(adminPage(formData)).on(409, "user-kept"),
  });
}

function afterDeletion(clubId: string, kind: "league" | "social"): Triage {
  const club = competitionNotices.at(clubHref(clubId));
  return { refused: club.on(404, "gone"), refreshRefused: true, land: club.done(kind) };
}

export async function deleteLeague(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "leagueId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/leagues/{leagueId}", { params: { path } }), afterDeletion(path.clubId, "league"));
}

export async function deleteSocial(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "socialId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/socials/{socialId}", { params: { path } }), afterDeletion(path.clubId, "social"));
}
