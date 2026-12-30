"use server";

import { COACHING } from "@/lib/coaching";
import { ids, write } from "@/lib/writes";

const followingFrom = (formData: FormData): boolean => formData.get("following") === "true";

export async function followSocial(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/socials/{socialId}/followers/{playerId}", { params: { path }, body: { following: followingFrom(formData) } }),
    { land: `/socials/${path.socialId}` },
  );
}

export async function followCoaching(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "sessionId", "playerId");
  if (!path) return;
  await write(
    (api) =>
      api.PUT("/clubs/{clubId}/coaching/sessions/{sessionId}/followers/{playerId}", {
        params: { path },
        body: { following: followingFrom(formData) },
      }),
    { land: COACHING },
  );
}
