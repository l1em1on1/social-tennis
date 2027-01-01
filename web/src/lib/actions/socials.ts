"use server";

import { NOT_OFFERED } from "@/words/writes";
import { optionalForApi, wholeOrBlank } from "@/lib/form-numbers";
import { isId } from "@/lib/ids";
import type { components } from "@/lib/api/schema";
import { SOCIAL_FORMATS, SOCIAL_RATING_WEIGHTS, SOCIAL_SINGLES } from "@/lib/social";
import { WEEKDAYS, hhmm, isTime } from "@/lib/times";
import { ids, write, writeForm, type Reply } from "@/lib/writes";
import { socialNotices } from "@/words/social-notices";
import { socialWeekNotices } from "@/words/social-week-notices";
import { socialFormRefusal } from "@/components/social-form-refusals";
import { socialPage, socialAndWeek, weekPage } from "@/lib/social-pages";

/** A Social form's last refusal, by the API's field names ("name", "roundMinutes", "riverStart"…); "form" is the form's own. */
export interface SocialFormState {
  errors: Record<string, string[]>;
}

/** All but the weekday, which only a new Social gives. */
type SocialSettings = Omit<components["schemas"]["CreateSocialRequest"], "weekday">;
type WeekSettings = Pick<SocialSettings, "startTime" | "endTime" | "courtIds" | "format" | "riverStart" | "singles">;

const FORMATS = SOCIAL_FORMATS.map((option) => option.value);
const SINGLES = SOCIAL_SINGLES.map((option) => option.value);
const RATING_WEIGHTS = SOCIAL_RATING_WEIGHTS.map((option) => option.value);
const offered = <T extends string>(options: readonly T[], value: unknown): value is T => options.some((option) => option === value);
const NOT_FROM_THE_FORM: SocialFormState = { errors: { form: [NOT_OFFERED.choices] } };

/**
 * A number that's blank or isn't whole goes as 0, which the API refuses with
 * a code for that field. JSON has no NaN, and a null it can't bind
 * says nothing about which field.
 */
const wholeForApi = (value: FormDataEntryValue | null): number => {
  const number = wholeOrBlank(value);
  return number === null || Number.isNaN(number) ? 0 : number;
};

function weekSettingsFromForm(formData: FormData): WeekSettings | null {
  const startTime = formData.get("startTime");
  const endTime = formData.get("endTime");
  const format = formData.get("format");
  const riverStart = formData.get("riverStart");
  const singles = formData.get("singles");
  if (!isTime(startTime) || !isTime(endTime) || !offered(FORMATS, format) || !offered(SINGLES, singles)) {
    return null;
  }
  const river = format === "UpAndDownTheRiver";
  if (river && riverStart !== "ByLevel" && riverStart !== "AtRandom") {
    return null;
  }
  return {
    startTime: hhmm(startTime),
    endTime: hhmm(endTime),
    // The courts picked, in the form's order, the top court first. The API refuses none, or one that isn't the Club's.
    courtIds: formData.getAll("courtIds").filter(isId),
    format,
    // Only the river draws round 1 on its own: a start left from a format picked before is dropped.
    riverStart: river ? (riverStart as "ByLevel" | "AtRandom") : null,
    singles,
  };
}

function socialSettingsFromForm(formData: FormData): SocialSettings | null {
  const week = weekSettingsFromForm(formData);
  const name = formData.get("name");
  const gender = formData.get("gender") ?? "";
  // On the form whether scores are kept or not: hidden while they aren't, so it's kept for when they are again.
  const ratingWeight = formData.get("ratingWeight");
  if (
    !week ||
    typeof name !== "string" ||
    (gender !== "" && gender !== "Female" && gender !== "Male") ||
    !offered(RATING_WEIGHTS, ratingWeight)
  ) {
    return null;
  }
  return {
    ...week,
    name,
    roundMinutes: wholeForApi(formData.get("roundMinutes")),
    minLevel: optionalForApi(formData.get("minLevel")),
    maxLevel: optionalForApi(formData.get("maxLevel")),
    gender: gender === "" ? null : (gender as "Female" | "Male"),
    // An unticked box sends nothing, which means off.
    invitationOnly: formData.get("invitationOnly") === "on",
    keepScores: formData.get("keepScores") === "on",
    ratingWeight,
    // Without Keep scores these boxes aren't there, and a hidden field sends each that's on, so they're kept as ratingWeight is.
    drawsUseSocialRating: formData.get("drawsUseSocialRating") === "on",
    showRatingsToMembers: formData.get("showRatingsToMembers") === "on",
  };
}

/** A 400 that names no field: the form says what it says of a choice it doesn't offer. */
const badInForm = ({ status }: Reply): Record<string, string[]> | undefined => (status === 400 ? NOT_FROM_THE_FORM.errors : undefined);

/** On top of the form, which keeps what was typed. */
const refusedInForm = (reply: Reply): Record<string, string[]> | undefined =>
  badInForm(reply) ?? (reply.status === 409 ? { form: [socialFormRefusal(reply.type)] } : undefined);

/** The first week opens for replies at once. */
export async function createSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = ids(formData, "clubId");
  const weekday = formData.get("weekday");
  const settings = socialSettingsFromForm(formData);
  if (!path || !settings || !offered(WEEKDAYS, weekday)) {
    return NOT_FROM_THE_FORM;
  }

  return writeForm((api) => api.POST("/clubs/{clubId}/socials", { params: { path }, body: { ...settings, weekday } }), {
    inForm: badInForm,
    land: ({ id }) => socialNotices.at(socialPage(id)).done("created"),
  });
}

/**
 * The settings reach every week not started yet, except what a week changed for
 * itself.
 */
export async function updateSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = ids(formData, "socialId");
  const settings = socialSettingsFromForm(formData);
  if (!path || !settings) {
    return NOT_FROM_THE_FORM;
  }

  return writeForm((api) => api.PUT("/socials/{socialId}", { params: { path }, body: settings }), {
    inForm: refusedInForm,
    land: socialNotices.at(socialPage(path.socialId)).done("saved"),
  });
}

/** What's set back to the Social's follows the Social again. */
export async function updateSocialWeek(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = socialAndWeek(formData);
  const settings = weekSettingsFromForm(formData);
  const note = formData.get("note") ?? "";
  if (!path || !settings || typeof note !== "string") {
    return NOT_FROM_THE_FORM;
  }

  return writeForm(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}", {
        params: { path },
        body: { ...settings, note: note.trim() === "" ? null : note },
      }),
    { inForm: refusedInForm, land: socialWeekNotices.at(weekPage(path)).done("saved") },
  );
}

/** There's no undoing it. */
export async function endSocial(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId");
  if (!path) return;
  await write((api) => api.POST("/socials/{socialId}/end", { params: { path } }), {
    land: socialNotices.at(socialPage(path.socialId)).done("ended"),
  });
}
