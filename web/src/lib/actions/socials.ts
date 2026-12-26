"use server";

import { redirect } from "next/navigation";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import type { components } from "@/lib/api/schema";
import { SOCIAL_FORMATS, SOCIAL_RATING_WEIGHTS, SOCIAL_SINGLES, isWeekDate } from "@/lib/social";
import { WEEKDAYS, hhmm, isTime } from "@/lib/times";
import { ids, refuse, write, writeCall, writeForm, type Reply, type Triage, type Written } from "@/lib/writes";
import { invitationNotices, socialManagerNotices, socialNotices } from "@/app/(app)/manage/socials/[socialId]/notices";
import {
  callNotices,
  drawChangeNotices,
  drawNotices,
  drawRemovalNotices,
  listNotices,
  socialWeekNotices,
} from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { replyNotices } from "@/app/(app)/socials/[socialId]/weeks/[date]/notices";
import { socialFormRefusal } from "@/components/social-form-refusals";
import { socialGameNotices, socialScoreNotices } from "@/components/social-score-notices";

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
const NOT_OFFERED: SocialFormState = { errors: { form: ["Some of the choices weren't ones this form offers. Reload and try again."] } };

/** NaN when it isn't a whole number. */
const wholeOrBlank = (value: FormDataEntryValue | null): number | null =>
  typeof value !== "string" || value.trim() === "" ? null : /^\d{1,5}$/.test(value.trim()) ? Number(value) : Number.NaN;

/**
 * A number that's blank or isn't whole goes as 0, which the API refuses with
 * its own words beside the field. JSON has no NaN, and a null it can't bind
 * says nothing about which field.
 */
const wholeForApi = (value: FormDataEntryValue | null): number => {
  const number = wholeOrBlank(value);
  return number === null || Number.isNaN(number) ? 0 : number;
};

/**
 * Blank is any level; one that isn't whole goes as 0, which the API refuses.
 */
const levelForApi = (value: FormDataEntryValue | null): number | null => {
  const level = wholeOrBlank(value);
  return level === null ? null : Number.isNaN(level) ? 0 : level;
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
    minLevel: levelForApi(formData.get("minLevel")),
    maxLevel: levelForApi(formData.get("maxLevel")),
    gender: gender === "" ? null : (gender as "Female" | "Male"),
    // An unticked box sends nothing, which means off.
    invitationOnly: formData.get("invitationOnly") === "on",
    keepScores: formData.get("keepScores") === "on",
    ratingWeight,
    // Without Keep scores its box isn't there, and a hidden field sends it while it's on, so it's kept as ratingWeight is.
    drawsUseSocialRating: formData.get("drawsUseSocialRating") === "on",
  };
}

/** A 400 with no messages of the API's own: the form says what it says of a choice it doesn't offer. */
const badInForm = ({ status }: Reply): Record<string, string[]> | undefined => (status === 400 ? NOT_OFFERED.errors : undefined);

/** On top of the form, which keeps what was typed. */
const refusedInForm = (reply: Reply): Record<string, string[]> | undefined =>
  badInForm(reply) ?? (reply.status === 409 ? { form: [socialFormRefusal(reply.type)] } : undefined);

const socialPage = (socialId: string): string => `/manage/socials/${socialId}`;

interface SocialWeek {
  socialId: string;
  date: string;
}

function socialAndWeek(formData: FormData): SocialWeek | null {
  const path = ids(formData, "socialId");
  const date = formData.get("date");
  return path && isWeekDate(date) ? { ...path, date } : null;
}

const weekPage = ({ socialId, date }: SocialWeek): string => `${socialPage(socialId)}/weeks/${date}`;

/** The first week opens for replies at once. */
export async function createSocial(_previous: SocialFormState, formData: FormData): Promise<SocialFormState> {
  const path = ids(formData, "clubId");
  const weekday = formData.get("weekday");
  const settings = socialSettingsFromForm(formData);
  if (!path || !settings || !offered(WEEKDAYS, weekday)) {
    return NOT_OFFERED;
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
    return NOT_OFFERED;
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
    return NOT_OFFERED;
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

const backFromSocialManagers = (socialId: string): Triage => ({
  refused: socialManagerNotices.at(socialPage(socialId)).on(409, "changed"),
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  lostRace: [403],
  land: socialPage(socialId),
});

export async function assignSocialManager(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/**
 * Someone who runs a Social takes it from another who does. The Club's managers still run it. Its own
 * managers can't take it from themselves, and aren't offered it; a refusal (`self-removal`) says so all the same.
 */
export async function unassignSocialManager(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId", "userId");
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/managers/{userId}", { params: { path } }), backFromSocialManagers(path.socialId));
}

/** Names whom by the Player: the page has their name. */
function backFromInvitations(
  formData: FormData,
  done: "invited" | "uninvited",
): { path: { socialId: string; playerId: string }; triage: Triage } | null {
  const path = ids(formData, "socialId");
  if (!path) return null;
  const player = ids(formData, "playerId");
  if (!player) refuse(invitationNotices.at(socialPage(path.socialId)).on(400, "pick"));
  const land = invitationNotices.at(`${socialPage(path.socialId)}?player=${player.playerId}`).done(done);
  // 403: they don't run it any more themselves, as for its managers (backFromSocialManagers): a lost race.
  return { path: { ...path, ...player }, triage: { lostRace: [403], land } };
}

export async function inviteToSocial(formData: FormData): Promise<void> {
  const back = backFromInvitations(formData, "invited");
  if (!back) return;
  await write((api) => api.PUT("/socials/{socialId}/invitations/{playerId}", { params: { path: back.path } }), back.triage);
}

/**
 * Someone who runs a Social takes a member off its invitations. While it's invitation only, they come off the weeks
 * still to come, and no longer see it. Nobody's told.
 */
export async function uninviteFromSocial(formData: FormData): Promise<void> {
  const back = backFromInvitations(formData, "uninvited");
  if (!back) return;
  await write((api) => api.DELETE("/socials/{socialId}/invitations/{playerId}", { params: { path: back.path } }), back.triage);
}

function backFromWeek(path: SocialWeek, done: "opened" | "cancelled" | "back"): Triage {
  const week = socialWeekNotices.at(weekPage(path));
  return { refused: week.on(409, "changed"), land: week.done(done) };
}

export async function openSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/open", { params: { path } }), backFromWeek(path, "opened"));
}

export async function callForPlayers(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const call = callNotices.at(weekPage(path));
  await write((api) => api.POST("/socials/{socialId}/sessions/{date}/calls", { params: { path } }), {
    refused: call.on(409, "changed"),
    land: call.done("called"),
  });
}

/**
 * It counts as ended, so the week after it opens when the last one played ends.
 */
export async function cancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "cancelled"));
}

export async function uncancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "back"));
}

/** Called on each move, from the list's up and down buttons. */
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

const memberWeekPage = ({ socialId, date }: SocialWeek): string => `/socials/${socialId}/weeks/${date}`;

/**
 * Out sends no "Happy to play singles" tick, since it clears it. A 400 (the
 * week dropped singles meanwhile) reloads the page as it is now.
 */
export async function replyToSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  const player = ids(formData, "playerId");
  const answer = formData.get("answer");
  if (!path || !player || (answer !== "In" && answer !== "Maybe" && answer !== "Out")) return;
  const viewer = await getViewer();
  if (!viewer.players.some(({ id }) => id === player.playerId)) return;

  // The Player travels beside the notice: the page names whose reply it was.
  const reply = replyNotices.at(`${memberWeekPage(path)}?player=${player.playerId}`);
  await write(
    (api) =>
      api.PUT("/socials/{socialId}/sessions/{date}/replies/{playerId}", {
        params: { path: { ...path, ...player } },
        body: { answer, happyToPlaySingles: answer !== "Out" && formData.get("happyToPlaySingles") === "on" },
      }),
    { refused: [reply.on(400, "changed"), reply.on(409, "changed")], land: reply.done("saved") },
  );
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

const isPlace = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;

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
