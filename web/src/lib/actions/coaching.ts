"use server";

import { COACHING, COACHING_AUDIENCES, coachingSessionHref, manageCoachingHref } from "@/lib/coaching";
import type { components } from "@/lib/api/schema";
import { isDay } from "@/lib/dates";
import { WEEKDAYS, hhmm, isTime } from "@/lib/times";
import { ids, write, writeForm, type FormState, type Reply, type Triage } from "@/lib/writes";
import { coachingNotices, manageCoachingNotices, manageCoachingWords } from "@/words/coaching";

type Schemas = components["schemas"];

const { form: words } = manageCoachingWords;

const UNKNOWN: FormState = { errors: { form: [words.unknown] } };

const refusedInForm = (reply: Reply): FormState["errors"] | undefined =>
  reply.type === "coaching-players-in" ? { weekday: [words.playersIn] } : reply.status === 400 ? UNKNOWN.errors : undefined;

function inThem(state: FormState, fields: Readonly<Record<string, string>>): FormState {
  return {
    errors: Object.fromEntries(
      Object.entries(state.errors).map(([field, messages]) => [field, field in fields ? [fields[field]] : messages]),
    ),
  };
}

function weekFrom<const K extends string>(formData: FormData, ...names: K[]): (Record<K, string> & { date: string }) | null {
  const path = ids(formData, ...names);
  const date = formData.get("date");
  return path && isDay(date) ? { ...path, date } : null;
}

const joining: Triage = { refused: [coachingNotices.at(COACHING).on(409)], refreshRefused: true, land: COACHING };

export async function joinCoachingWeek(formData: FormData): Promise<void> {
  const path = weekFrom(formData, "clubId", "sessionId", "playerId");
  if (!path) return;
  await write(
    (api) => api.PUT("/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/players/{playerId}", { params: { path } }),
    joining,
  );
}

export async function leaveCoachingWeek(formData: FormData): Promise<void> {
  const path = weekFrom(formData, "clubId", "sessionId", "playerId");
  if (!path) return;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/players/{playerId}", { params: { path } }),
    joining,
  );
}

function sessionFrom(formData: FormData): Schemas["CreateCoachingSessionRequest"] | null {
  const name = formData.get("name");
  const audience = COACHING_AUDIENCES.find((offered) => offered === formData.get("audience"));
  const weekday = WEEKDAYS.find((offered) => offered === formData.get("weekday"));
  const startTime = formData.get("startTime");
  const endTime = formData.get("endTime");
  const places = formData.get("places");
  const note = formData.get("note");
  if (
    typeof name !== "string" ||
    !audience ||
    !weekday ||
    !isTime(startTime) ||
    !isTime(endTime) ||
    typeof places !== "string" ||
    typeof note !== "string"
  ) {
    return null;
  }
  return {
    name,
    audience,
    weekday,
    startTime: hhmm(startTime),
    endTime: hhmm(endTime),
    // One that isn't a whole number goes as 0, which the API refuses.
    places: places.trim() === "" ? null : /^\d{1,4}$/.test(places.trim()) ? Number(places) : 0,
    note,
  };
}

/** A new one, or a change to the one `sessionId` names. */
export async function saveCoachingSession(_previous: FormState, formData: FormData): Promise<FormState> {
  const path = ids(formData, "clubId");
  const existing = ids(formData, "clubId", "sessionId");
  const session = sessionFrom(formData);
  if (!path || !session) return UNKNOWN;
  const triage: Triage = {
    inForm: refusedInForm,
    land: manageCoachingNotices.at(manageCoachingHref(path.clubId)).done("saved"),
  };
  const state = await (existing
    ? writeForm((api) => api.PUT("/clubs/{clubId}/coaching/sessions/{sessionId}", { params: { path: existing }, body: session }), triage)
    : writeForm((api) => api.POST("/clubs/{clubId}/coaching/sessions", { params: { path }, body: session }), triage));
  return inThem(state, words.session.errors);
}

export async function removeCoachingSession(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "sessionId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/coaching/sessions/{sessionId}", { params: { path } }), {
    refused: manageCoachingNotices.at(coachingSessionHref(path.clubId, path.sessionId)).on(409),
    refreshRefused: true,
    land: manageCoachingNotices.at(manageCoachingHref(path.clubId)).done("removed"),
  });
}

const cancelling = (clubId: string, sessionId: string, done: "called-off" | "back-on"): Triage => {
  const page = manageCoachingNotices.at(coachingSessionHref(clubId, sessionId));
  return { refused: page.on(409), refreshRefused: true, land: page.done(done) };
};

export async function callOffCoachingWeek(formData: FormData): Promise<void> {
  const path = weekFrom(formData, "clubId", "sessionId");
  if (!path) return;
  await write(
    (api) => api.PUT("/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/cancelled", { params: { path } }),
    cancelling(path.clubId, path.sessionId, "called-off"),
  );
}

export async function bringBackCoachingWeek(formData: FormData): Promise<void> {
  const path = weekFrom(formData, "clubId", "sessionId");
  if (!path) return;
  await write(
    (api) => api.DELETE("/clubs/{clubId}/coaching/sessions/{sessionId}/weeks/{date}/cancelled", { params: { path } }),
    cancelling(path.clubId, path.sessionId, "back-on"),
  );
}

/** A new one, or a change to the one `coachId` names. */
export async function saveCoach(_previous: FormState, formData: FormData): Promise<FormState> {
  const path = ids(formData, "clubId");
  const existing = ids(formData, "clubId", "coachId");
  const name = formData.get("name");
  const email = formData.get("email");
  const about = formData.get("about");
  if (!path || typeof name !== "string" || typeof email !== "string" || typeof about !== "string") return UNKNOWN;
  const body = { name, email, about };
  const triage: Triage = {
    inForm: refusedInForm,
    land: manageCoachingNotices.at(manageCoachingHref(path.clubId)).done("saved"),
  };
  const state = await (existing
    ? writeForm((api) => api.PUT("/clubs/{clubId}/coaching/coaches/{coachId}", { params: { path: existing }, body }), triage)
    : writeForm((api) => api.POST("/clubs/{clubId}/coaching/coaches", { params: { path }, body }), triage));
  return inThem(state, words.coach.errors);
}

export async function removeCoach(formData: FormData): Promise<void> {
  const path = ids(formData, "clubId", "coachId");
  if (!path) return;
  await write((api) => api.DELETE("/clubs/{clubId}/coaching/coaches/{coachId}", { params: { path } }), {
    land: manageCoachingNotices.at(manageCoachingHref(path.clubId)).done("removed"),
  });
}
