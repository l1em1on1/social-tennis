"use server";

import { pastResultsHref } from "@/lib/admin-href";
import type { components } from "@/lib/api/schema";
import { ids, refuse, write } from "@/lib/writes";
import { pastResultsNotices } from "@/app/(app)/admin/clubs/[clubId]/past-results/notices";

/**
 * An Admin uploads a Club's spreadsheet of Past results. The API reads it and keeps it as a preview, which the page
 * shows for the Admin to save or discard. A file it can't read comes back as one notice: the API's reason is for the
 * API's callers, and the page says what a file needs.
 */
export async function uploadPastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  const page = pastResultsHref(path.clubId);
  const refused = pastResultsNotices.at(page).on(400, "file");
  const file = formData.get("file");
  // A form sent with no file chosen still has the field, as an empty file (HTML's form data).
  if (!(file instanceof File) || file.size === 0) refuse(refused);
  await write(
    (api) =>
      api.POST("/clubs/{clubId}/past-results", {
        params: { path },
        // The contract types a file as a string, OpenAPI's binary: the form below carries the file itself.
        body: { file: file.name },
        // openapi-fetch docs, "bodySerializer": a FormData goes as multipart, with its own boundary.
        bodySerializer: () => {
          const form = new FormData();
          form.append("file", file);
          return form;
        },
      }),
    { refused, refresh: [page, "page"], land: page },
  );
}

/**
 * Saves the preview the Admin looked over, by its id, replacing what was saved before: with a level for each new name
 * given one, and whose each shared name is. One gone meanwhile lands quietly; a shared name left unpicked, or one that
 * became shared since the page was read, lands back on it, to pick.
 */
export async function savePastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "uploadId");
  if (!path) return;
  const page = pastResultsHref(path.clubId);
  const notices = pastResultsNotices.at(page);
  await write((api) => api.PUT("/clubs/{clubId}/past-results/{uploadId}", { params: { path }, body: namesDecided(formData) }), {
    refresh: [page, "page"],
    refused: [notices.on(409), notices.on(400, "invalid")],
    land: notices.done("saved"),
  });
}

/** What the preview's form says of its names: each new name's level, beside it, and each shared name's pick. */
function namesDecided(formData: FormData): components["schemas"]["SavePastResultsRequest"] {
  const levels = formData.getAll("level");
  const newNames = formData.getAll("newName").map((name, i) => [name, levels[i]] as const);
  const picks = [];
  for (let i = 0; formData.has(`pickName-${i}`); i++) {
    const name = formData.get(`pickName-${i}`);
    const playerId = formData.get(`pick-${i}`);
    if (typeof name === "string" && typeof playerId === "string") picks.push({ name, playerId });
  }
  return {
    levels: newNames.flatMap(([name, level]) =>
      typeof name === "string" && typeof level === "string" && /^[1-5]$/.test(level) ? [{ name, level: Number(level) }] : [],
    ),
    picks,
  };
}

/** Removes an upload: the preview, discarded, or the saved one. */
export async function removePastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "uploadId");
  if (!path) return;
  const page = pastResultsHref(path.clubId);
  await write((api) => api.DELETE("/clubs/{clubId}/past-results/{uploadId}", { params: { path } }), {
    refresh: [page, "page"],
    land: pastResultsNotices.at(page).done(formData.get("saved") === "true" ? "removed" : "discarded"),
  });
}
