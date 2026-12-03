import "server-only";
import type { apiWithSession } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";

type Api = Awaited<ReturnType<typeof apiWithSession>>;

export type ClubSocial = components["schemas"]["ClubSocial"];
export type SocialWeek = components["schemas"]["GetSocialSessionResponse"];

/** A Social as a member sees it on the Socials tab (#15): the Social, and its next week as `GET …/sessions/{date}` gives it. */
export interface MemberSocial {
  social: ClubSocial;
  /** Its next week, with the list and the caller's Players' replies; null once it has ended, or has no week to come. */
  week: SocialWeek | null;
}

export interface MemberClubSocials {
  club: { id: string; name: string };
  socials: MemberSocial[];
}

/**
 * Each Club's Socials, with each running one's next week read whole (#15): `GET /clubs/{clubId}/socials` carries no
 * replies, so the week's own read gives the list, its places and the caller's Players' replies (#330's notes). A Club
 * has a few Socials, read side by side. Null if any read fails.
 */
export async function readMemberSocials(api: Api, clubs: { id: string; name: string }[]): Promise<MemberClubSocials[] | null> {
  const read = await Promise.all(
    clubs.map(async (club) => {
      const { data } = await api.GET("/clubs/{clubId}/socials", { params: { path: { clubId: club.id } } });
      if (!data) return null;
      const socials = await Promise.all(
        data.socials.map(async (social): Promise<MemberSocial | null> => {
          const next = social.endedAt === null ? social.nextSession : null;
          if (!next) return { social, week: null };
          const { data: week, response } = await api.GET("/socials/{socialId}/sessions/{date}", {
            params: { path: { socialId: social.id, date: next.date } },
          });
          // A 404: it ended between the two reads, and its week went with it.
          return week ? { social, week } : response.status === 404 ? { social, week: null } : null;
        }),
      );
      return socials.every((social): social is MemberSocial => social !== null) ? { club, socials } : null;
    }),
  );
  return read.every((club): club is MemberClubSocials => club !== null) ? read : null;
}

/**
 * The Player's next week they've said In or Maybe to (#15), for Home: the soonest of their Clubs' Socials' next weeks,
 * open or under way. A later week opened early isn't read, so one answered there shows once it's the next.
 */
export function nextAnswered(clubs: MemberClubSocials[], playerId: string): { social: ClubSocial; week: SocialWeek } | null {
  const answered = clubs
    .flatMap((club) => club.socials)
    .flatMap(({ social, week }) =>
      week &&
      (week.status === "Open" || week.status === "Started") &&
      week.yourPlayers.some((player) => player.playerId === playerId && (player.answer === "In" || player.answer === "Maybe"))
        ? [{ social, week }]
        : [],
    );
  answered.sort((a, b) => `${a.week.date}T${a.week.startTime}`.localeCompare(`${b.week.date}T${b.week.startTime}`));
  return answered[0] ?? null;
}
