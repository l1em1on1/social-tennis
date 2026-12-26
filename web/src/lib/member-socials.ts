import "server-only";
import type { Api } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";

type ClubSocial = components["schemas"]["ClubSocial"];
type SocialWeek = components["schemas"]["GetSocialSessionResponse"];
export type MemberClubSocials = components["schemas"]["MemberClubSocials"];

/** Null if the read fails. */
export async function readMemberSocials(api: Api): Promise<MemberClubSocials[] | null> {
  const { data } = await api.GET("/socials");
  return data?.clubs ?? null;
}

/**
 * A later week opened early isn't read, so one answered there shows once it's
 * the next.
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
