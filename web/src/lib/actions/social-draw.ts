"use server";

import { isId } from "@/lib/ids";
import { isPlace, isWeekDate } from "@/lib/social";
import { write, writeCall, type Triage, type Written } from "@/lib/writes";
import { drawChangeNotices, drawNotices, drawRemovalNotices } from "@/words/social-week-notices";
import { type SocialWeek, socialAndWeek, weekPage } from "@/lib/social-pages";

/**
 * Made again, it starts over from the list: names swapped in the draw go back.
 */
export async function makeSocialDraw(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const draw = drawNotices.at(weekPage(path));
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/draw", { params: { path } }), {
    refused: draw.on(409, "changed"),
    land: draw.done(formData.get("again") === "1" ? "redrawn" : "drawn"),
  });
}

export async function removeSocialDraw(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const removal = drawRemovalNotices.at(weekPage(path));
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/draw", { params: { path } }), {
    refused: removal.on(409, "changed"),
    land: removal.done("undrawn"),
  });
}

/**
 * Called from the tap that makes the change, as the list's moves are, so the
 * draw can take back what it showed. A place or round the draw no longer has (a
 * 400 or 404: made again under the page) is things having moved.
 */
function backInDraw(path: SocialWeek): Pick<Triage, "refused" | "refreshRefused"> {
  const change = drawChangeNotices.at(weekPage(path));
  return { refused: [400, 404, 409].map((status) => change.on(status, "changed")), refreshRefused: true };
}

export async function swapInSocialDraw(socialId: string, date: string, round: number, first: number, second: number): Promise<Written> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(round) || !isPlace(first) || !isPlace(second) || first === second) return;
  const path = { socialId, date };
  return writeCall(
    (api) =>
      api.POST("/socials/{socialId}/sessions/{date}/draw/rounds/{round}/swaps", {
        params: { path: { ...path, round } },
        body: { first, second },
      }),
    backInDraw(path),
  );
}

/**
 * For every round. Whoever held it waits instead: the two swap places on the
 * list too.
 */
export async function giveSocialDrawPlace(socialId: string, date: string, place: number, entryId: string): Promise<Written> {
  if (!isId(socialId) || !isWeekDate(date) || !isPlace(place) || !isId(entryId)) return;
  const path = { socialId, date };
  return writeCall(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/draw/places/{place}", {
        params: { path: { ...path, place } },
        body: { entryId },
      }),
    backInDraw(path),
  );
}
