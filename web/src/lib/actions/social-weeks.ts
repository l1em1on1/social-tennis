"use server";

import { holdsPlayer } from "@/lib/viewer";
import { ids, write, type Triage } from "@/lib/writes";
import { callNotices, socialWeekNotices } from "@/words/social-week-notices";
import { replyNotices } from "@/words/social-reply-notices";
import { type SocialWeek, socialAndWeek, weekPage, memberWeekPage } from "@/lib/social-pages";

function backFromWeek(path: SocialWeek, done: "opened" | "cancelled" | "back"): Triage {
  const week = socialWeekNotices.at(weekPage(path));
  return { refused: week.on(409, "changed"), land: week.done(done) };
}

export async function openSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/open", { params: { path } }), backFromWeek(path, "opened"));
}

export async function callForPlayers(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const call = callNotices.at(weekPage(path));
  await write((api) => api.POST("/socials/{socialId}/sessions/{date}/calls", { params: { path } }), {
    refused: call.on(409, "changed"),
    land: call.done("called"),
  });
}

/**
 * It counts as ended, so the week after it opens when the last one played ends.
 */
export async function cancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "cancelled"));
}

export async function uncancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "back"));
}

/**
 * Out sends no "Happy to play singles" tick, since it clears it. A 400 (the
 * week dropped singles meanwhile) reloads the page as it is now.
 */
export async function replyToSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  const player = ids(formData, "playerId");
  const answer = formData.get("answer");
  if (!path || !player || (answer !== "In" && answer !== "Maybe" && answer !== "Out")) return;
  if (!(await holdsPlayer(player.playerId))) return;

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
