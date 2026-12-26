import type { components } from "@/lib/api/schema";
import { clubHref } from "@/lib/club";

type Schemas = components["schemas"];

export type CoachingAudience = Schemas["CoachingAudience"];
export type Coach = Schemas["CoachSummary"];
export type ManagedSession = Schemas["ManagedCoachingSession"];
export type ManagedWeek = Schemas["ManagedCoachingWeek"];
export type MemberClubCoaching = Schemas["MemberClubCoaching"];
export type MemberSession = Schemas["MemberCoachingSession"];
export type MemberWeek = Schemas["MemberCoachingWeek"];

export const COACHING = "/coaching";

export const COACHING_AUDIENCES: CoachingAudience[] = ["Adults", "Juniors"];

/** The API's `CoachingSession` and `Coach` limits. */
export const COACHING_LIMITS = { name: 100, note: 500, about: 500, places: 100 };

export const manageCoachingHref = (clubId: string): string => `${clubHref(clubId)}/coaching`;

export const coachingSessionHref = (clubId: string, sessionId: string): string => `${manageCoachingHref(clubId)}/sessions/${sessionId}`;

export const coachHref = (clubId: string, coachId: string): string => `${manageCoachingHref(clubId)}/coaches/${coachId}`;

export const placesLeft = (places: number | null, taken: number): number | null => (places === null ? null : Math.max(0, places - taken));
