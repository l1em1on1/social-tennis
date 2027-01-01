"use server";

import { redirect } from "next/navigation";
import { wholeOrBlank } from "@/lib/form-numbers";
import { isId } from "@/lib/ids";
import { isWeekDate } from "@/lib/social";
import { ids, refuse, write, writeCall, type Triage } from "@/lib/writes";
import { listNotices } from "@/words/social-week-notices";
import { type SocialWeek, socialAndWeek, weekPage } from "@/lib/social-pages";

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

const backFromList = (path: SocialWeek, land: Triage["land"]): Triage => ({
  refused: listNotices.at(weekPage(path)).on(409, "changed"),
  land,
});

export async function addPlayerToSocialList(formData: FormData): Promise<void> {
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

export async function addGuestToSocialList(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  const name = formData.get("name");
  const level = wholeOrBlank(formData.get("level"));
  if (!path) return;
  const page = weekPage(path);
  const list = listNotices.at(page);
  const guest = list.on(400, "guest");
  if (typeof name !== "string" || Number.isNaN(level)) refuse(guest);
  await write((api) => api.POST("/socials/{socialId}/sessions/{date}/list/guests", { params: { path }, body: { name, level } }), {
    refused: [guest, list.on(409, "changed")],
    land: listNotices.at(`${page}?name=${encodeURIComponent(name.trim())}`).done("guest-added"),
  });
}

export async function removeFromSocialList(formData: FormData): Promise<void> {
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
