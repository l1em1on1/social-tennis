"use server";

import { guestNotices, historyHref } from "@/lib/guest-results";
import { membersHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { ids, refuse, write } from "@/lib/writes";

export async function setGuestCredit(data: FormData): Promise<void> {
  const path = ids(data, "clubId", "playerId");
  if (!path) return;
  const mode = data.get("mode");
  const link = mode === "link";
  // The player may leave while the form is open. Undoing their last link then removes their history page.
  const back = guestNotices.at(link ? historyHref(path.clubId, path.playerId) : membersHref(path.clubId));
  const invalid = back.on(400, "list-changed");
  if (!link && mode !== "undo") refuse(invalid);
  const results = data.getAll("result").map((value) => {
    const [gameId, place] = String(value).split(":");
    if (!isId(gameId) || !Number.isSafeInteger(Number(place))) refuse(invalid);
    return { gameId, place: Number(place) };
  });
  await write((api) => api.PUT("/clubs/{clubId}/members/{playerId}/guest-results", { params: { path }, body: { link, results } }), {
    refused: [invalid, back.on(404, "list-changed"), back.on(409, "list-changed")],
    refreshRefused: true,
    land: back.done(link ? "linked" : "removed"),
  });
}
