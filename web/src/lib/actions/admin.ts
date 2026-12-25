"use server";

import { adminHref } from "@/lib/admin-href";
import { isId } from "@/lib/ids";
import { ids, refuse, write } from "@/lib/writes";
import { clubNotices, removalNotices, roleNotices } from "@/app/(app)/admin/notices";

/** A Club's name refused, on the Admin page: by the API, or before asking it when the form's values aren't ones it sends. */
const clubNameRefused = clubNotices.at("/admin").on(400, "name");

/**
 * An Admin creates a Club. Pages that list Clubs show it: the whole app refreshes, and Admin comes back without a
 * refusal from before.
 */
export async function createClub(formData: FormData): Promise<void> {
  const name = formData.get("name");
  if (typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.POST("/clubs", { body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

/** An Admin gives a Club another name. */
export async function renameClub(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  const name = formData.get("name");
  if (!path || typeof name !== "string") refuse(clubNameRefused);
  await write((api) => api.PUT("/clubs/{clubId}", { params: { path }, body: { name } }), { refused: clubNameRefused, land: "/admin" });
}

/** An Admin makes a User a manager of a Club, from that User's next request. */
export async function makeClubManager(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

/** An Admin takes the Club manager role from a User, from that User's next request. Any Players of theirs stay in the Club. */
export async function removeClubManager(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/managers/{userId}", { params: { path } }));
}

/** An Admin makes a User an Admin too, from that User's next request. */
export async function grantAdmin(formData: FormData): Promise<void> {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.PUT("/users/{userId}/roles/{role}", { params: { path: { ...path, role: "Admin" } } }));
}

/** The Admin page at the view (a search, a Club or everyone) and page of the Users list a form was on, to come back to with a refusal. */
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
 * An Admin takes the Admin role from a User. The API refuses (409) to remove it
 * from the last one or from one set in configuration; the page disables those
 * buttons, so a refusal means the list changed underneath it.
 */
export async function revokeAdmin(formData: FormData): Promise<void> {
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
export async function deleteUser(formData: FormData): Promise<void> {
  const path = ids(formData, "userId");
  if (!path) return;
  await write((api) => api.DELETE("/users/{userId}", { params: { path } }), {
    // The API's type, or the same words for any other 409.
    refused: removalNotices.at(adminPage(formData)).on(409, "user-kept"),
  });
}
