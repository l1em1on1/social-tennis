import { levelRangeWords } from "@/words/levels";
import type { components } from "@/lib/api/schema";
import { pageStart } from "@/lib/paging";
import type { Query } from "@/lib/writes/core";

type Schemas = components["schemas"];

/** The API's `Player.MinLevel` to `MaxLevel`, 5 the strongest. */
export const LEVELS = [1, 2, 3, 4, 5];

export interface LevelRange {
  minLevel: number | null;
  maxLevel: number | null;
}

/** "Levels 3–5" or "Level 2"; null for any level. */
export const describeLevels = ({ minLevel: min, maxLevel: max }: LevelRange): string | null =>
  min === null || max === null ? null : min === max ? levelRangeWords.one(min) : levelRangeWords.several({ min, max });

export const GENDERS: NonNullable<Schemas["PlayerGender"]>[] = ["Male", "Female"];

export const clubHref = (clubId: string): string => `/manage/clubs/${clubId}`;

export const endedLeaguesHref = (clubId: string): string => `${clubHref(clubId)}/ended-leagues`;

export const PRE_APPROVED = "pre-approved";

export interface MembersView {
  search: string;
  level?: number | "none";
  gender?: NonNullable<Schemas["PlayerGender"]>;
  offset: number;
}

/** Anything in the query that the page doesn't offer is left out. */
export function membersView({ q, level, gender, offset }: Query): MembersView {
  return {
    search: typeof q === "string" ? q.trim() : "",
    level: level === "none" ? level : LEVELS.find((offered) => String(offered) === level),
    gender: GENDERS.find((offered) => offered === gender),
    offset: pageStart(offset),
  };
}

export function membersQuery({ search, level, gender, offset = 0 }: Partial<MembersView>): string {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (level) params.set("level", String(level));
  if (gender) params.set("gender", gender);
  if (offset > 0) params.set("offset", String(offset));
  return params.toString();
}

export function membersHref(clubId: string, view: Partial<MembersView> = {}): string {
  const query = membersQuery(view);
  return `${clubHref(clubId)}/members${query && `?${query}`}`;
}

export const guestResultsHref = (clubId: string, playerId: string): string => `${membersHref(clubId)}/${playerId}/guest-results`;
