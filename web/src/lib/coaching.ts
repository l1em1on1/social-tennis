import type { components } from "@/lib/api/schema";
import { clubHref } from "@/lib/club";
import type { SocialAnswer } from "@/lib/social";

type Schemas = components["schemas"];

export type CoachingAudience = Schemas["CoachingAudience"];
export type Coach = Schemas["CoachSummary"];
export type ManagedSession = Schemas["ManagedCoachingSession"];
export type ManagedWeek = Schemas["ManagedCoachingWeek"];
export type WeekOtherReplies = Schemas["CoachingWeekOtherReplies"];
export type MemberClubCoaching = Schemas["MemberClubCoaching"];
export type MemberSession = Schemas["MemberCoachingSession"];
export type MemberWeek = Schemas["MemberCoachingWeek"];

export const ANSWER_TONES = { In: "success", Maybe: "info" } as const;

/** What one of the caller's Players said to a week. */
export const answerOf = (week: MemberWeek, playerId: string): SocialAnswer | null =>
  week.yourReplies.find((reply) => reply.playerId === playerId)?.answer ?? null;

export interface NextCoaching {
  clubName: string;
  session: MemberSession;
  week: MemberWeek;
  answer: keyof typeof ANSWER_TONES;
}

/** The soonest week still on that the Player is in for, or a Maybe. */
export function nextCoaching(clubs: MemberClubCoaching[], playerId: string): NextCoaching | null {
  const answered = clubs.flatMap((club) =>
    club.sessions.flatMap((session) =>
      session.weeks.flatMap((week) => {
        const answer = answerOf(week, playerId);
        return !week.cancelled && (answer === "In" || answer === "Maybe") ? [{ clubName: club.name, session, week, answer }] : [];
      }),
    ),
  );
  answered.sort((a, b) => `${a.week.date}T${a.session.startTime}`.localeCompare(`${b.week.date}T${b.session.startTime}`));
  return answered[0] ?? null;
}

export const COACHING = "/coaching";

export const COACHING_AUDIENCES: CoachingAudience[] = ["Adults", "Juniors"];

/** The API's `CoachingSession` and `Coach` limits. */
export const COACHING_LIMITS = { name: 100, note: 500, about: 500, places: 100 };

export const manageCoachingHref = (clubId: string): string => `${clubHref(clubId)}/coaching`;

export const coachingSessionHref = (clubId: string, sessionId: string): string => `${manageCoachingHref(clubId)}/sessions/${sessionId}`;

export const coachHref = (clubId: string, coachId: string): string => `${manageCoachingHref(clubId)}/coaches/${coachId}`;

export const placesLeft = (places: number | null, taken: number): number | null => (places === null ? null : Math.max(0, places - taken));
