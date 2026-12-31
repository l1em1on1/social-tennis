"use server";

import { isDay } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { hhmm, isTime } from "@/lib/times";
import { ids, refuse, write, writeForm } from "@/lib/writes";
import { describeFieldError } from "@/words/field-errors";
import { arrangementNotices, scoreNotices, subNotices } from "@/words/game";
import { scoreFormNotices, scoreFormWords } from "@/words/score-entry";

/** The score form's last refusal, by the API's field names ("playedOn", "sets", "sets[1]"…); "form" is the form's own. */
export interface SubmitScoreState {
  errors: Record<string, string[]>;
}

function wholeNumber(value: FormDataEntryValue | null | undefined, digits = 3): number | null {
  return typeof value === "string" && new RegExp(`^\\d{1,${digits}}$`).test(value) ? Number(value) : null;
}

/**
 * What the API says is wrong with the Score comes back to the form, by field. A
 * Score changed since the form opened reopens the form with it as it is now
 * (ADR-0018); any other refusal goes back to the Match screen to say why.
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
  const winner = formData.get("retirementWinner");
  const note = formData.get("note");
  const invalid = { errors: { form: [scoreFormWords.invalid] } };
  if (!isId(gameId) || typeof playedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(playedOn)) {
    return invalid;
  }
  if (
    (mode !== "enter" && mode !== "correct" && mode !== "override" && mode !== "record" && mode !== "query") ||
    ((mode === "enter" || mode === "correct" || mode === "query") && !isId(playerId)) ||
    ((mode === "correct" || mode === "override" || mode === "query") && version === null) ||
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
  const path = { params: { path: { gameId } } };
  const asPlayer = { params: { path: { gameId, playerId: playerId as string } } };
  const score = scoreNotices.at(`/games/${gameId}`);
  return writeForm(
    async (api) =>
      mode === "enter"
        ? api.POST("/games/{gameId}/players/{playerId}/score", { ...asPlayer, body: entry })
        : mode === "correct"
          ? api.PUT("/games/{gameId}/players/{playerId}/score", { ...asPlayer, body: { ...entry, version: version! } })
          : mode === "query"
            ? api.PUT("/games/{gameId}/players/{playerId}/score/query", {
                ...asPlayer,
                body: { ...entry, note: typeof note === "string" && note.trim() ? note : null, version: version! },
              })
            : mode === "override"
              ? api.PUT("/games/{gameId}/score/override", { ...path, body: { ...entry, version: version! } })
              : api.POST("/games/{gameId}/score/record", { ...path, body: entry }),
    {
      fieldWords: describeFieldError,
      refused: [scoreFormNotices.at(`/games/${gameId}/score`).on(409, ["score-changed"]), score.on(403, "not-in-game"), score.on(409)],
      // The ladder, the Leagues list and the Match screen all show it.
      land: score.done(mode === "override" && formData.has("keep") ? "keep" : mode),
    },
  );
}

async function answerScore(formData: FormData, answer: "confirm" | "accept"): Promise<void> {
  const path = ids(formData, "gameId", "playerId");
  const version = wholeNumber(formData.get("version"), 10);
  if (!path || version === null) return;
  const score = scoreNotices.at(`/games/${path.gameId}`);
  const asked = { params: { path }, body: { version } };
  await write(
    (api) =>
      answer === "confirm"
        ? api.PUT("/games/{gameId}/players/{playerId}/score/confirmed", asked)
        : api.PUT("/games/{gameId}/players/{playerId}/score/query/accepted", asked),
    { refused: [score.on(403, "not-in-game"), score.on(409)], land: score.done(answer) },
  );
}

export async function confirmScore(formData: FormData): Promise<void> {
  await answerScore(formData, "confirm");
}

export async function acceptScore(formData: FormData): Promise<void> {
  await answerScore(formData, "accept");
}

async function setPlayed(formData: FormData, played: boolean): Promise<void> {
  const path = ids(formData, "gameId");
  if (!path) return;
  const score = scoreNotices.at(`/games/${path.gameId}`);
  await write(
    (api) =>
      played ? api.DELETE("/games/{gameId}/not-played", { params: { path } }) : api.PUT("/games/{gameId}/not-played", { params: { path } }),
    { refused: score.on(409), land: score.done(played ? "unvoid" : "void") },
  );
}

export async function voidGame(formData: FormData): Promise<void> {
  await setPlayed(formData, false);
}

export async function unvoidGame(formData: FormData): Promise<void> {
  await setPlayed(formData, true);
}

/** An empty Date clears the start time too. The last change stands. */
export async function arrangeGame(formData: FormData): Promise<void> {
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

async function subActor(formData: FormData): Promise<string | null | undefined> {
  const playerId = formData.get("playerId");
  if (playerId === null || playerId === "") return null;
  if (!isId(playerId)) return undefined;
  const viewer = await getViewer();
  return viewer.players.some((player) => player.id === playerId) ? playerId : undefined;
}

export async function nameSubstitute(formData: FormData): Promise<void> {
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

/** It works even with subs turned off. */
export async function removeSubstitute(formData: FormData): Promise<void> {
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
