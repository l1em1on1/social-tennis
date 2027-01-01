"use server";

import { guestNotices } from "@/words/guest-results";
import { guestResultsHref, membersHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { ids, refuse, write } from "@/lib/writes";

export async function setGuestCredit(data: FormData): Promise<void> {
  const path = ids(data, "clubId", "playerId");
  if (!path) return;
  const mode = data.get("mode");
  const link = mode === "link";
  // A player can leave during confirmation. Their history may disappear on a refused link or the last undo.
  const members = guestNotices.at(membersHref(path.clubId));
  const back = link ? guestNotices.at(guestResultsHref(path.clubId, path.playerId)) : members;
  const invalid = back.on(400, "list-changed");
  if (!link && mode !== "undo") refuse(invalid);
  const results = data.getAll("result").map((value) => {
    const [gameId, place] = String(value).split(":");
    if (!isId(gameId) || !Number.isSafeInteger(Number(place))) refuse(invalid);
    return { gameId, place: Number(place) };
  });
  await write((api) => api.PUT("/clubs/{clubId}/members/{playerId}/guest-results", { params: { path }, body: { link, results } }), {
    refused: [invalid, members.on(404, "list-changed"), back.on(409, "list-changed")],
    refreshRefused: true,
    land: back.done(link ? "linked" : "removed"),
  });
}
