import type { components } from "@/lib/api/schema";

/**
 * The Socials' stories' world (#15 PR 4b), as the mock API's fixed data has it: Thursday Club Night, open for anyone,
 * on one court this week, and Friday Mornings, for women at levels 2 to 4. Names and lists are as members see them,
 * with no Level, gender or Rating. Only the stories import it.
 */
type Schemas = components["schemas"];

const id = (kind: string, n: number) => `00000000-0000-4000-8000-000000${kind}${String(n).padStart(4, "0")}`;

export const CLUB_NIGHT_ID = id("51", 1);
export const FRIDAY_ID = id("51", 2);

export const PLAYERS = {
  alex: { id: id("70", 1), name: "Alex Morgan" },
  sam: { id: id("70", 2), name: "Sam Morgan" },
  jo: { id: id("70", 3), name: "Jo Bennett" },
  nia: { id: id("70", 7), name: "Nia Brooks" },
  ella: { id: id("70", 8), name: "Ella Grant" },
  chris: { id: id("70", 4), name: "Chris Lee" },
} as const;

/** A name on a week's list, as a member sees it: no details. */
export function named(n: number, player: { id: string; name: string } | { guest: string }, singles = false): Schemas["SocialListEntry"] {
  return "guest" in player
    ? { id: id("60", n), playerId: null, name: player.guest, guest: true, happyToPlaySingles: false, details: null }
    : { id: id("60", n), playerId: player.id, name: player.name, guest: false, happyToPlaySingles: singles, details: null };
}

export function yours(
  player: { id: string; name: string },
  answer: Schemas["SocialAnswer"],
  extra: { singles?: boolean; keptOutBy?: Schemas["SocialLimit"] } = {},
): Schemas["SocialSessionPlayer"] {
  return {
    playerId: player.id,
    name: player.name,
    answer,
    happyToPlaySingles: extra.singles ?? false,
    keptOutBy: extra.keptOutBy ?? null,
    rounds: [],
  };
}

/** Club Night's open week: one court, so Jo, Nia, Alex and a guest play; Ella and Chris wait; Sam's a Maybe. */
export const CLUB_NIGHT_LIST: Schemas["SocialSessionList"] = {
  playing: [named(1, PLAYERS.jo), named(2, PLAYERS.nia, true), named(3, PLAYERS.alex), named(4, { guest: "Pat Visitor" })],
  waiting: [named(5, PLAYERS.ella, true), named(6, PLAYERS.chris, true)],
  maybes: [named(7, PLAYERS.sam)],
  doublesCourts: 1,
  singlesCourts: 0,
};

/** A week of a Social, as `GET …/sessions/{date}` answers a member. */
export function weekOf(own: Partial<Schemas["GetSocialSessionResponse"]> = {}): Schemas["GetSocialSessionResponse"] {
  return {
    socialId: CLUB_NIGHT_ID,
    socialName: "Thursday Club Night",
    clubId: id("c0", 1),
    date: "2026-11-26",
    startTime: "19:00:00",
    endTime: "21:00:00",
    courts: 1,
    format: "FullRedraw",
    riverStart: null,
    singles: "Allowed",
    roundMinutes: 30,
    keepScores: false,
    note: "Just court 3 this week: the juniors have the rest.",
    status: "Open",
    changed: true,
    canManage: false,
    list: CLUB_NIGHT_LIST,
    draw: null,
    yourPlayers: [yours(PLAYERS.alex, "In"), yours(PLAYERS.sam, "Maybe")],
    ...own,
  };
}

/** Friday Mornings' week opened early: two in, too few for a court, and the limits keeping Jo and Sam out. */
export const FRIDAY_WEEK = weekOf({
  socialId: FRIDAY_ID,
  socialName: "Friday Mornings",
  date: "2026-11-27",
  startTime: "10:00:00",
  endTime: "12:00:00",
  courts: 2,
  format: "UpAndDownTheRiver",
  riverStart: "ByLevel",
  singles: "None",
  roundMinutes: 20,
  keepScores: true,
  note: null,
  changed: false,
  list: { playing: [], waiting: [named(15, PLAYERS.nia), named(16, PLAYERS.ella)], maybes: [], doublesCourts: 0, singlesCourts: 0 },
  yourPlayers: [yours(PLAYERS.alex, null), yours(PLAYERS.sam, null, { keptOutBy: "NoLevel" })],
});

const socialOf = (week: Schemas["GetSocialSessionResponse"], own: Partial<Schemas["ClubSocial"]>): Schemas["ClubSocial"] => ({
  id: week.socialId,
  name: week.socialName,
  weekday: "Thursday",
  startTime: week.startTime,
  endTime: week.endTime,
  courts: 2,
  format: week.format,
  riverStart: week.riverStart,
  singles: week.singles,
  minLevel: null,
  maxLevel: null,
  gender: null,
  keepScores: week.keepScores,
  endedAt: null,
  nextSession: null,
  canManage: false,
  ...own,
});

export const CLUB_NIGHT = socialOf(weekOf(), {});
export const FRIDAY_MORNINGS = socialOf(FRIDAY_WEEK, { weekday: "Friday", minLevel: 2, maxLevel: 4, gender: "Female" });
export const SUMMER_EVENINGS = socialOf(weekOf(), {
  id: id("51", 3),
  name: "Summer Evenings",
  weekday: "Wednesday",
  startTime: "18:30:00",
  endTime: "20:30:00",
  endedAt: "2026-09-30T19:30:00Z",
});
