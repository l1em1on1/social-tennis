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

/** A Social's settings, as the API takes them: all but its weekday, which only a new one gives. */
type SocialSettings = Omit<components["schemas"]["CreateSocialRequest"], "weekday">;
/** The settings of one week: its times, courts and format. */
type WeekSettings = Pick<SocialSettings, "startTime" | "endTime" | "courtIds" | "format" | "riverStart" | "singles">;

const FORMATS = SOCIAL_FORMATS.map((option) => option.value);
const SINGLES = SOCIAL_SINGLES.map((option) => option.value);
const RATING_WEIGHTS = SOCIAL_RATING_WEIGHTS.map((option) => option.value);
/** Whether a field holds one of the choices its form offers. */
const offered = <T extends string>(options: readonly T[], value: unknown): value is T => options.some((option) => option === value);
const NOT_OFFERED: SocialFormState = { errors: { form: ["Some of the choices weren't ones this form offers. Reload and try again."] } };

/** A whole number from a form field, or null when it's blank; NaN when it isn't one. */
const wholeOrBlank = (value: FormDataEntryValue | null): number | null =>
  typeof value !== "string" || value.trim() === "" ? null : /^\d{1,5}$/.test(value.trim()) ? Number(value) : Number.NaN;

/**
 * A number the API needs, from a form field: one that's blank or isn't whole goes as 0, which the API refuses with its
 * own words beside the field ("A round lasts from 5 to 180 minutes."). JSON has no NaN, and a null it can't bind says
 * nothing about which field.
 */
const wholeForApi = (value: FormDataEntryValue | null): number => {
  const number = wholeOrBlank(value);
  return number === null || Number.isNaN(number) ? 0 : number;
};

/** A Level from a form's select: blank is any level; one that isn't whole goes as 0, which the API refuses. */
const levelForApi = (value: FormDataEntryValue | null): number | null => {
  const level = wholeOrBlank(value);
  return level === null ? null : Number.isNaN(level) ? 0 : level;
};

/**
 * What a week can set for itself, from a Social's or a week's form: its times, courts, format with the river's round-1
 * start (only for the river), and singles. Null if a value isn't one the form offers.
 */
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

/**
 * A Social's settings from its form: the week's, and its name, round, limits, Invitation only, Keep scores, how much its
 * games count, and whether its draws go by its own ratings.
 */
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

/** The same, or why a Social, or a week, can't change now (a 409), on top of the form, which keeps what was typed. */
const refusedInForm = (reply: Reply): Record<string, string[]> | undefined =>
  badInForm(reply) ?? (reply.status === 409 ? { form: [socialFormRefusal(reply.type)] } : undefined);

/** The address of a Social's page for its managers. */
const socialPage = (socialId: string): string => `/manage/socials/${socialId}`;

/** A week of a Social, as a form names it: a week is its date. */
interface SocialWeek {
  socialId: string;
  date: string;
}

/** The week of a Social a form is about; null when either is missing or isn't one. */
function socialAndWeek(formData: FormData): SocialWeek | null {
  const path = ids(formData, "socialId");
  const date = formData.get("date");
  return path && isWeekDate(date) ? { ...path, date } : null;
}

/** The address of a week's page for its managers. */
const weekPage = ({ socialId, date }: SocialWeek): string => `${socialPage(socialId)}/weeks/${date}`;

/**
 * A Club's manager, or a Social manager there, creates a Social. It runs weekly from the first date on its weekday
 * still to come, and that week is open for replies at once. A refusal comes back as the API's own messages, which the
 * form shows beside the fields they name.
 */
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
 * Its manager changes a Social's settings: they reach every week not started yet, except what a week changed
 * for itself. Its weekday stays. A refusal comes back beside the fields, or, once it has ended, on top of the form.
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

/**
 * Its manager changes one week of a Social, for that week alone: its times, courts, format, singles and note,
 * until it starts. What's set back to the Social's follows the Social again.
 */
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

/** Its manager ends a Social: the weeks not started go, with their lists. There's no undoing it. */
export async function endSocial(formData: FormData): Promise<void> {
  const path = ids(formData, "socialId");
  if (!path) return;
  await write((api) => api.POST("/socials/{socialId}/end", { params: { path } }), {
    land: socialNotices.at(socialPage(path.socialId)).done("ended"),
  });
}

/**
 * Back to a Social's page after a change to who runs it: refused by the API's type, which the page says, or else
 * without any message from before.
 */
const backFromSocialManagers = (socialId: string): Triage => ({
  refused: socialManagerNotices.at(socialPage(socialId)).on(409, "changed"),
  // 403: they don't run it any more themselves, so the page they're sent back to says it isn't there.
  lostRace: [403],
  land: socialPage(socialId),
});

/**
 * Someone who runs a Social gives it to a Social manager of its Club, who runs it beside them: a manager of
 * the Club, or one of its own managers. One who isn't a Social manager any more is refused (`not-a-social-manager`).
 */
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

/** Back to a Social's page after a change to its invitations, naming whom by the Player: the page has their name. */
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

/** Someone who runs a Social invites a member of its Club to it: they're told, unless they've turned their emails off. */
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

/**
 * Back to a week's page after it's opened, cancelled or brought back, until it starts: what happened, or why not
 * by the API's 409 type.
 */
function backFromWeek(path: SocialWeek, done: "opened" | "cancelled" | "back"): Triage {
  const week = socialWeekNotices.at(weekPage(path));
  return { refused: week.on(409, "changed"), land: week.done(done) };
}

/** Its manager opens a week early: it takes replies from now until it starts, and its list can change until it ends. */
export async function openSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/open", { params: { path } }), backFromWeek(path, "opened"));
}

/** Whoever runs it calls for players for a week: the members it's for who haven't said In or Out are asked. */
export async function callForPlayers(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const call = callNotices.at(weekPage(path));
  await write((api) => api.POST("/socials/{socialId}/sessions/{date}/calls", { params: { path } }), {
    refused: call.on(409, "changed"),
    land: call.done("called"),
  });
}

/** Its manager cancels a week. It counts as ended, so the week after it opens when the last one played ends. */
export async function cancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.PUT("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "cancelled"));
}

/** Its manager brings a cancelled week back, list and all, as it was. */
export async function uncancelSocialWeek(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  await write((api) => api.DELETE("/socials/{socialId}/sessions/{date}/cancelled", { params: { path } }), backFromWeek(path, "back"));
}

/**
 * Its manager puts a week's list in a new order, as the League start orders its ladder: every In, by
 * their id on the list, top first. Called on each move, from the list's up and down buttons. The page refreshes with
 * the order as saved, and the answer is "saved"; if the list changed meanwhile (`list-changed`), or the week can't
 * change now, it reloads saying why.
 */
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

/** Back to the week's page after a change to its list: what changed, by name, or why it didn't. */
const backFromList = (path: SocialWeek, land: Triage["land"]): Triage => ({
  refused: listNotices.at(weekPage(path)).on(409, "changed"),
  land,
});

/** Its manager adds a member to a week's list, In at the end, whatever the Social's limits. */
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

/** Its manager adds a guest to a week's list: someone with no account, by name, In at the end, with a Level if given. */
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

/** The address of a week's page for members, where they reply. */
const memberWeekPage = ({ socialId, date }: SocialWeek): string => `/socials/${socialId}/weeks/${date}`;

/**
 * A member replies to a week of a Social for one of their Players: In, Maybe or Out, with "Happy to play
 * singles" where the week allows singles; Out sends no tick, since it clears it. The Player is one this login holds;
 * the API checks again, and the limits. Back to the week's page, which shows where they stand, or why the reply didn't
 * save, by the API's 409 type. A 400 (the week dropped singles meanwhile) reloads it as it is now.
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

/**
 * Its manager takes anyone off a week's list, on the night too: the rest keep their order, and a Player may reply
 * again while the week takes replies, until it starts.
 */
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
 * Its manager makes a week's draw, or makes it again, from the list's places as they are, while the week is
 * open, until it starts. Made again, it starts over from the list: names swapped in the draw go back.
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

/** Its manager takes a week's draw away, in the same window as making it. The list stays as it is. */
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
 * After a change to the draw from its names, called from the tap that makes it, as the list's moves are: the
 * page refreshes with the draw as it is now, and the answer is "saved", or the page saying why not, which the draw
 * goes to, having taken back what it said it did. A place or round the draw no longer has (a 400 or 404: made again
 * under the page) is things having moved.
 */
function backInDraw(path: SocialWeek): Pick<Triage, "refused" | "refreshRefused"> {
  const change = drawChangeNotices.at(weekPage(path));
  return { refused: [400, 404, 409].map((status) => change.on(status, "changed")), refreshRefused: true };
}

/** Whether this could be a place in a draw. The API says whether the draw has it. */
const isPlace = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000;

/** Its manager swaps two places in one round of a week's draw, until the week ends: on any court, empty or not. */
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
 * Its manager gives someone waiting a place in a week's draw, for every round, until the week ends. Whoever held
 * it waits instead: the two swap places on the list too.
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

/** Games a side won, from a form's number box: a whole number from 0 to 99, or null. */
function gamesOf(value: FormDataEntryValue | null): number | null {
  return typeof value === "string" && /^\d{1,2}$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** The week's page a score came from: its managers', or its members'. */
const scorePage = (formData: FormData, path: SocialWeek): string =>
  formData.get("from") === "manage" ? weekPage(path) : memberWeekPage(path);

/** The statuses of a score, or a game added, that came too late: a game the draw no longer has (404), say. */
const MOVED_IN_DRAW = [403, 404, 409];

/**
 * Someone in a game, or whoever runs the Social, puts its score in: the games each side won, during or after
 * the session, where the week keeps scores. It's final at once; correcting it sends the version it was read with
 * (ADR-0018), so two at once can't overwrite each other unseen. Back to the week's page it came from: what went in, or
 * why not, by the API's type, with everything refreshed either way.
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
 * In the river, someone adds a game they played, with its score, by picking its players from the draw:
 * for scores put in after the night. Its managers add any game. The players are the draw's places, as their holders
 * held them in that round. Back to the week's page, as a score comes back.
 */
export async function addSocialGame(formData: FormData): Promise<void> {
  const path = socialAndWeek(formData);
  if (!path) return;
  const added = socialGameNotices.at(scorePage(formData, path));
  const round = wholeOrBlank(formData.get("round"));
  const court = wholeOrBlank(formData.get("court"));
  /** The places picked for one side of a Game added by hand; one left blank is left out. */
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

/** Whether a game added is on a court of the river, by the form's count of its courts. */
const inTheRiverForm = (formData: FormData, court: number): boolean => court <= Number(formData.get("riverCourts") ?? 0);
