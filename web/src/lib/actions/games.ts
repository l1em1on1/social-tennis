"use server";

import { trimUnusedSets } from "@/lib/score";
import { isDay } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { hhmm, isTime } from "@/lib/times";
import { ids, refuse, write, writeForm } from "@/lib/writes";
import { arrangementNotices, scoreNotices, subNotices } from "@/app/(app)/games/[gameId]/notices";
import { scoreFormNotices } from "@/app/(app)/games/[gameId]/score/notices";

/** The score form's last refusal, by the API's field names ("playedOn", "sets", "sets[1]"…); "form" is the form's own. */
export interface SubmitScoreState {
  errors: Record<string, string[]>;
}

/** A whole number of up to `digits` digits from a form field, or null when it's blank or isn't one. */
function wholeNumber(value: FormDataEntryValue | null | undefined, digits = 3): number | null {
  return typeof value === "string" && new RegExp(`^\\d{1,${digits}}$`).test(value) ? Number(value) : null;
}

/**
 * A Score from the score form: entered by a Player who played the Game,
 * corrected by one while the Stage is open, overridden by a Manager, or
 * recorded by a Manager for a Game nobody scored. A refusal of the Score
 * itself comes back as the API's own messages, which the form shows by the
 * field they name. A Score changed since the form opened reopens the form with
 * it as it is now (ADR-0018); any other refusal sends them back to the Match
 * screen to see why.
 */
export async function submitScore(_previous: SubmitScoreState, formData: FormData): Promise<SubmitScoreState> {
  const gameId = formData.get("gameId");
  const mode = formData.get("mode") ?? "enter";
  const playerId = formData.get("playerId");
  const version = wholeNumber(formData.get("version"), 10);
  const playedOn = formData.get("playedOn");
  const firsts = formData.getAll("first").map((value) => wholeNumber(value));
  const seconds = formData.getAll("second").map((value) => wholeNumber(value));
  const firstTiebreaks = formData.getAll("firstTiebreak");
  const secondTiebreaks = formData.getAll("secondTiebreak");
  const choice = formData.get("retirementWinner");
  const winner = choice === "" ? null : choice;
  const invalid = { errors: { form: ["Some of the values weren't ones this form offers. Reload and try again."] } };
  if (!isId(gameId) || typeof playedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(playedOn)) {
    return invalid;
  }
  if (
    (mode !== "enter" && mode !== "correct" && mode !== "override" && mode !== "record") ||
    ((mode === "enter" || mode === "correct") && !isId(playerId)) ||
    ((mode === "correct" || mode === "override") && version === null) ||
    firsts.length !== seconds.length ||
    firstTiebreaks.length !== firsts.length ||
    secondTiebreaks.length !== firsts.length ||
    firsts.some((value) => value === null) ||
    seconds.some((value) => value === null) ||
    (winner !== null && winner !== "1" && winner !== "2")
  ) {
    return invalid;
  }

  const entry = {
    playedOn,
    sets: firsts.map((first, index) => ({
      first: first!,
      second: seconds[index]!,
      firstTiebreak: wholeNumber(firstTiebreaks[index]),
      secondTiebreak: wholeNumber(secondTiebreaks[index]),
    })),
    retirementWinner: winner === null ? null : Number(winner),
  };
  // Native controls submit every set and both point boxes, including unused zeros.
  for (const set of entry.sets) {
    if (set.firstTiebreak === 0 && set.secondTiebreak === 0) {
      set.firstTiebreak = set.secondTiebreak = null;
    }
  }
  trimUnusedSets(entry.sets);
  const path = { params: { path: { gameId } } };
  const asPlayer = { params: { path: { gameId, playerId: playerId as string } } };
  const score = scoreNotices.at(`/games/${gameId}`);
  return writeForm(
    async (api) =>
      mode === "enter"
        ? api.POST("/games/{gameId}/players/{playerId}/score", { ...asPlayer, body: entry })
        : mode === "correct"
          ? api.PUT("/games/{gameId}/players/{playerId}/score", { ...asPlayer, body: { ...entry, version: version! } })
          : mode === "override"
            ? api.PUT("/games/{gameId}/score/override", { ...path, body: { ...entry, version: version! } })
            : api.POST("/games/{gameId}/score/record", { ...path, body: entry }),
    {
      refused: [scoreFormNotices.at(`/games/${gameId}/score`).on(409, ["score-changed"]), score.on(403, "not-in-game"), score.on(409)],
      // The ladder, the Leagues list and the Match screen all show it.
      land: score.done(mode),
    },
  );
}

/**
 * A Manager marks a Game not played, or undoes that. The Match screen
 * it came from shows the result; a Game scored or a Stage closed meanwhile
 * comes back as the refusal it is.
 */
async function setPlayed(formData: FormData, played: boolean) {
  const path = ids(formData, "gameId");
  if (!path) return;
  const score = scoreNotices.at(`/games/${path.gameId}`);
  await write(
    (api) =>
      played ? api.DELETE("/games/{gameId}/not-played", { params: { path } }) : api.PUT("/games/{gameId}/not-played", { params: { path } }),
    { refused: score.on(409), land: score.done(played ? "unvoid" : "void") },
  );
}

export async function voidGame(formData: FormData) {
  await setPlayed(formData, false);
}

export async function unvoidGame(formData: FormData) {
  await setPlayed(formData, true);
}

/**
 * A Player in a Game sets the Date its Players agreed with its start time,
 * and the Court note; an empty Date clears them. A Date needs a time. The last
 * change stands. Back to the Game, which says how it went.
 */
export async function arrangeGame(formData: FormData) {
  const ours = ids(formData, "gameId", "playerId");
  const date = formData.get("date");
  const startTime = formData.get("startTime");
  const court = formData.get("court");
  if (!ours) return;
  const { gameId, playerId } = ours;
  const viewer = await getViewer();
  if (!viewer.players.some((player) => player.id === playerId)) return;
  const arrangement = arrangementNotices.at(`/games/${gameId}`);
  const invalid = arrangement.on(400, "invalid");
  // Only an empty field clears the Date: anything else that isn't a day is refused, not taken as "none".
  if (typeof date === "string" && date.trim() !== "" && !isDay(date)) refuse(invalid);
  if (isDay(date) && !isTime(startTime)) refuse(arrangement.on(400, "time"));

  await write(
    (api) =>
      api.PUT("/games/{gameId}/players/{playerId}/date", {
        params: { path: { gameId, playerId } },
        body: {
          date: isDay(date) ? date : null,
          startTime: isDay(date) && isTime(startTime) ? hhmm(startTime) : null,
          court: typeof court === "string" && court.trim() ? court : null,
        },
      }),
    {
      refused: [invalid, arrangement.on(403, "not-in-game"), arrangement.on(409)],
      // Clearing the date has its own message: nothing is agreed then.
      land: arrangement.done(isDay(date) ? "arranged" : "unarranged"),
    },
  );
}

/** The Acting Player a sub form acts as: one this login holds, or none when the League's manager acts. */
async function subActor(formData: FormData): Promise<string | null | undefined> {
  const playerId = formData.get("playerId");
  if (playerId === null || playerId === "") return null;
  if (!isId(playerId)) return undefined;
  const viewer = await getViewer();
  return viewer.players.some((player) => player.id === playerId) ? playerId : undefined;
}

/**
 * A sub plays one Game for a regular Player who can't make it: named,
 * or changed, by a Player on that Side or by the League's manager. It stands
 * at once. A refusal goes back to the Match screen, which says why.
 */
export async function nameSubstitute(formData: FormData) {
  const game = ids(formData, "gameId");
  if (!game) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;
  const sub = subNotices.at(`/games/${game.gameId}`);
  const replaced = ids(formData, "replacedPlayerId");
  if (!replaced) refuse(sub.on(400, "who"));
  const substitute = ids(formData, "substituteId");
  if (!substitute) refuse(sub.on(400, "pick"));

  await write(
    (api) =>
      playerId
        ? api.PUT("/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}", {
            params: { path: { ...game, ...replaced, playerId } },
            body: substitute,
          })
        : api.PUT("/games/{gameId}/substitutes/{replacedPlayerId}", { params: { path: { ...game, ...replaced } }, body: substitute }),
    {
      // 400: not an active member of the Club, by the time it reached the API.
      refused: [sub.on(400, "not-member"), sub.on(403, "not-on-side"), sub.on(409)],
      // Home's games, and the sub's own Home, change too.
      land: sub.done("named"),
    },
  );
}

/** The regular Player plays their Game again: their sub is taken out, even with subs turned off. */
export async function removeSubstitute(formData: FormData) {
  const path = ids(formData, "gameId", "replacedPlayerId");
  if (!path) return;
  const playerId = await subActor(formData);
  if (playerId === undefined) return;

  const sub = subNotices.at(`/games/${path.gameId}`);
  await write(
    (api) =>
      playerId
        ? api.DELETE("/games/{gameId}/players/{playerId}/substitutes/{replacedPlayerId}", { params: { path: { ...path, playerId } } })
        : api.DELETE("/games/{gameId}/substitutes/{replacedPlayerId}", { params: { path } }),
    { refused: [sub.on(403, "not-on-side"), sub.on(409)], land: sub.done("removed") },
  );
}
