"use server";

import { wholeOrBlank } from "@/lib/form-numbers";
import { isPlace } from "@/lib/social";
import { ids, refuse, write } from "@/lib/writes";
import { socialGameNotices, socialScoreNotices } from "@/words/social-score-notices";
import { type SocialWeek, socialAndWeek, weekPage, memberWeekPage } from "@/lib/social-pages";

function gamesOf(value: FormDataEntryValue | null): number | null {
  return typeof value === "string" && /^\d{1,2}$/.test(value.trim()) ? Number(value.trim()) : null;
}

const scorePage = (formData: FormData, path: SocialWeek): string =>
  formData.get("from") === "manage" ? weekPage(path) : memberWeekPage(path);

/**
 * The API's answers to a score, or a game added, that came too late: a game the
 * draw no longer has (404), say.
 */
const MOVED_IN_DRAW = [403, 404, 409];

/**
 * It's final at once; correcting it sends the version it was read with
 * (ADR-0018), so two at once can't overwrite each other unseen. Everything
 * refreshes, refused or not.
 */
export async function scoreSocialGame(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  const game = ids(formData, "gameId");
  if (!path || !game) return;
  const score = socialScoreNotices.at(`${scorePage(formData, path)}?game=${game.gameId}`);
  const side1 = gamesOf(formData.get("side1"));
  const side2 = gamesOf(formData.get("side2"));
  if (side1 === null || side2 === null) refuse(score.on(400, "games"));
  const version = formData.get("version");

  await write(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/games/{gameId}/score", {
        params: { path: { ...path, ...game } },
        body: { side1, side2, version: typeof version === "string" && /^\d+$/.test(version) ? Number(version) : null },
      }),
    {
      // A 400 is a level score in the river, or games out of range.
      refused: [score.on(400, side1 === side2 ? "level" : "games"), ...MOVED_IN_DRAW.map((status) => score.on(status, "changed"))],
      refreshRefused: true,
      land: score.done("saved"),
    },
  );
}

/**
 * The players are the draw's places, as their holders held them in that round.
 */
export async function addSocialGame(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const added = socialGameNotices.at(scorePage(formData, path));
  const round = wholeOrBlank(formData.get("round"));
  const court = wholeOrBlank(formData.get("court"));
  const side = (name: string): number[] =>
    formData
      .getAll(name)
      .map((value) => wholeOrBlank(value))
      .filter((place): place is number => isPlace(place));
  const side1Games = gamesOf(formData.get("side1Games"));
  const side2Games = gamesOf(formData.get("side2Games"));
  if (side1Games === null || side2Games === null) refuse(added.on(400, "games"));
  if (!round || !court || Number.isNaN(round) || Number.isNaN(court)) refuse(added.on(400, "game"));

  const placesVersion = formData.get("placesVersion");
  await write(
    (api) =>
      api.POST("/socials/{socialId}/sessions/{date}/games", {
        params: { path },
        body: {
          round,
          court,
          side1: side("side1"),
          side2: side("side2"),
          side1Games,
          side2Games,
          // The draw's places as they were picked: a list changed since is a 409 `draw-changed`.
          placesVersion: typeof placesVersion === "string" && /^\d+$/.test(placesVersion) ? Number(placesVersion) : -1,
        },
      }),
    {
      // A 400 is a level score in the river, or a round, court or side that doesn't fit.
      refused: [
        added.on(400, side1Games === side2Games && inTheRiverForm(formData, court) ? "level" : "game"),
        ...MOVED_IN_DRAW.map((status) => added.on(status, "changed")),
      ],
      refreshRefused: true,
      land: added.done("added"),
    },
  );
}

const inTheRiverForm = (formData: FormData, court: number): boolean => court <= Number(formData.get("riverCourts") ?? 0);
