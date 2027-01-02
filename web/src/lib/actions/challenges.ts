"use server";

import type { components } from "@/lib/api/schema";
import { isDay } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { scoreFrom, versionFrom } from "@/lib/score-fields";
import { hhmm, isTime } from "@/lib/times";
import { ids, write, writeForm, type FormState } from "@/lib/writes";
import { challengeNotices, challengeRefusals, challengeWords } from "@/words/challenges";
import { NOT_OFFERED } from "@/words/writes";

type Arrangement = components["schemas"]["ArrangeChallengeRequest"];
type ScoreFormat = components["schemas"]["ScoreFormat"];

const pageOf = (challengeId: string): string => `/challenges/${challengeId}`;

function arrangementFrom(formData: FormData): Arrangement | null {
  const [date, startTime, court] = ["date", "startTime", "court"].map((name) => formData.get(name));
  return isDay(date)
    ? {
        date,
        startTime: isTime(startTime) ? hhmm(startTime) : null,
        court: typeof court === "string" && court.trim() ? court : null,
      }
    : null;
}

/** Null for games won. */
function scoreFormatFrom(formData: FormData): ScoreFormat | null {
  if (formData.get("scoring") !== "Sets") return null;
  const setsPerGame = Number(formData.get("setsPerGame"));
  return {
    gamesPerSet: Number(formData.get("gamesPerSet")),
    setsPerGame,
    matchTiebreakDecider: setsPerGame === 3 && formData.get("matchTiebreakDecider") === "on",
  };
}

const refusedInForm = (type: string | undefined): FormState["errors"] | undefined =>
  type !== undefined && Object.hasOwn(challengeRefusals, type)
    ? { form: [challengeRefusals[type as keyof typeof challengeRefusals]] }
    : undefined;

export async function createChallenge(_previous: FormState, formData: FormData): Promise<FormState> {
  const path = ids(formData, "clubId", "playerId");
  const kind = formData.get("kind");
  if (!path || (kind !== "Counts" && kind !== "Friendly" && kind !== "Private")) return { errors: { form: [NOT_OFFERED.choices] } };

  const doubles = formData.get("format") === "Doubles";
  const picked = Object.fromEntries(
    (doubles ? ["partnerId", "opponentId", "secondOpponentId"] : ["opponentId"]).map((name) => [name, formData.get(name)]),
  );
  const arrangement = arrangementFrom(formData);
  const missing = Object.keys(picked).filter((name) => !isId(picked[name]));
  if (missing.length > 0 || !arrangement) {
    return {
      errors: {
        ...Object.fromEntries(missing.map((name) => [name, [challengeWords.form.pick]])),
        ...(arrangement ? {} : { date: [challengeWords.when.day] }),
      },
    };
  }

  const { partnerId, opponentId, secondOpponentId } = picked as Record<string, string>;
  return writeForm(
    (api) =>
      api.POST("/clubs/{clubId}/players/{playerId}/challenges", {
        params: { path },
        body: {
          kind,
          partnerId: doubles ? partnerId : null,
          opponentIds: doubles ? [opponentId, secondOpponentId] : [opponentId],
          ...arrangement,
          scoreFormat: scoreFormatFrom(formData),
        },
      }),
    {
      inForm: ({ type }) => refusedInForm(type),
      land: ({ id }) => challengeNotices.at(pageOf(id)).done("made"),
    },
  );
}

export async function arrangeChallenge(_previous: FormState, formData: FormData): Promise<FormState> {
  const path = ids(formData, "challengeId", "playerId");
  const body = arrangementFrom(formData);
  if (!path) return { errors: { form: [NOT_OFFERED.values] } };
  if (!body) return { errors: { date: [challengeWords.when.day] } };
  const page = challengeNotices.at(pageOf(path.challengeId));
  return writeForm((api) => api.PUT("/challenges/{challengeId}/players/{playerId}/date", { params: { path }, body }), {
    refused: page.on(409),
    refreshRefused: true,
    land: page.done("changed"),
  });
}

async function answer(formData: FormData, said: "accepted" | "declined" | "cancelled"): Promise<void> {
  const path = ids(formData, "challengeId", "playerId");
  if (!path) return;
  const page = challengeNotices.at(pageOf(path.challengeId));
  await write((api) => api.PUT(`/challenges/{challengeId}/players/{playerId}/${said}`, { params: { path } }), {
    refused: page.on(409),
    refreshRefused: true,
    land: page.done(said),
  });
}

export async function acceptChallenge(formData: FormData): Promise<void> {
  await answer(formData, "accepted");
}

export async function declineChallenge(formData: FormData): Promise<void> {
  await answer(formData, "declined");
}

export async function cancelChallenge(formData: FormData): Promise<void> {
  await answer(formData, "cancelled");
}

export async function scoreChallenge(_previous: FormState, formData: FormData): Promise<FormState> {
  const path = ids(formData, "challengeId", "playerId");
  const score = scoreFrom(formData);
  if (!path || !score) return { errors: { form: [NOT_OFFERED.values] } };
  const page = challengeNotices.at(pageOf(path.challengeId));
  return writeForm(
    (api) =>
      api.PUT("/challenges/{challengeId}/players/{playerId}/score", {
        params: { path },
        body: { ...score, version: versionFrom(formData) },
      }),
    { refused: page.on(409), refreshRefused: true, land: page.done("scored") },
  );
}

export async function confirmChallengeScore(formData: FormData): Promise<void> {
  const path = ids(formData, "challengeId", "playerId");
  const version = versionFrom(formData);
  if (!path || version === null) return;
  const page = challengeNotices.at(pageOf(path.challengeId));
  await write((api) => api.PUT("/challenges/{challengeId}/players/{playerId}/score/confirmed", { params: { path }, body: { version } }), {
    refused: page.on(409),
    refreshRefused: true,
    land: page.done("confirmed"),
  });
}
