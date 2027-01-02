"use server";

import { pastResultsHref } from "@/lib/admin-href";
import type { components } from "@/lib/api/schema";
import type { Fallback } from "@/lib/writes/core";
import { isId } from "@/lib/ids";
import { ids, refuse, write } from "@/lib/writes";
import { pastResultsNotices } from "@/words/past-upload";

function destination(clubId: string, formData: FormData): { socialId?: string; page: string; gone: Fallback } | undefined {
  const socialId = formData.get("socialId") ?? undefined;
  if (socialId !== undefined && !isId(socialId)) return;
  return {
    socialId,
    page: pastResultsHref(clubId, socialId),
    gone: pastResultsNotices.at(pastResultsHref(clubId)).on(404, "gone"),
  };
}

/**
 * The API's reason for a file it can't read is for the API's callers, so the
 * page says what a file needs instead.
 */
export async function uploadPastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId");
  if (!path) return;
  const target = destination(path.clubId, formData);
  if (!target) return;
  const { socialId, page, gone } = target;
  const refused = pastResultsNotices.at(page).on(400, "file");
  const file = formData.get("file");
  // A form sent with no file chosen still has the field, as an empty file (HTML's form data).
  if (!(file instanceof File) || file.size === 0) refuse(refused);
  await write(
    (api) =>
      api.POST("/clubs/{clubId}/past-results", {
        params: { path, query: socialId ? { socialId } : undefined },
        // The contract types a file as a string, OpenAPI's binary: the form below carries the file itself.
        body: { file: file.name },
        // openapi-fetch docs, "bodySerializer": a FormData goes as multipart, with its own boundary.
        bodySerializer: () => {
          const form = new FormData();
          form.append("file", file);
          return form;
        },
      }),
    { refused: [refused, gone], refresh: [pastResultsHref(path.clubId), "page"], land: page },
  );
}

/**
 * By the preview's id: one gone meanwhile returns to the club. A shared name left
 * unpicked, or one that became shared since the page was read, lands back on
 * it, to pick.
 */
export async function savePastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "uploadId");
  if (!path) return;
  const target = destination(path.clubId, formData);
  if (!target) return;
  const { socialId, page, gone } = target;
  const notices = pastResultsNotices.at(page);
  await write(
    (api) =>
      api.PUT("/clubs/{clubId}/past-results/{uploadId}", {
        params: { path, query: socialId ? { socialId } : undefined },
        body: namesDecided(formData),
      }),
    {
      refresh: [pastResultsHref(path.clubId), "page"],
      refused: [gone, notices.on(409), notices.on(400, "invalid")],
      land: notices.done("saved"),
    },
  );
}

/** A name given to no one is someone new, with a level or none. */
function namesDecided(formData: FormData): components["schemas"]["SavePastResultsRequest"] {
  const picks = [];
  const levels = [];
  for (let i = 0; formData.has(`name-${i}`); i++) {
    const name = formData.get(`name-${i}`);
    const playerId = formData.get(`pick-${i}`);
    const level = formData.get(`level-${i}`);
    if (typeof name !== "string") continue;
    if (typeof playerId === "string" && playerId !== "") picks.push({ name, playerId });
    else if (typeof level === "string") levels.push({ name, level: /^[1-5]$/.test(level) ? Number(level) : null });
  }
  return { levels, picks };
}

export async function removePastResults(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "uploadId");
  if (!path) return;
  const target = destination(path.clubId, formData);
  if (!target) return;
  const { socialId, page, gone } = target;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/past-results/{uploadId}", { params: { path, query: socialId ? { socialId } : undefined } }),
    {
      refresh: [pastResultsHref(path.clubId), "page"],
      refused: gone,
      land: pastResultsNotices.at(page).done(formData.get("saved") === "true" ? "removed" : "discarded"),
    },
  );
}
