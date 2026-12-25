import type { components } from "@/lib/api/schema";
import { pageStart } from "@/lib/paging";
import type { Query } from "@/lib/writes/core";

type Schemas = components["schemas"];

export const ROLE_NAMES: Record<Schemas["ClubRoleKind"], string> = {
  Manager: "Manager",
  LeagueManager: "League manager",
  SocialManager: "Social manager",
};

/** The Levels a Club gives its members (the API's `Player.MinLevel` to `MaxLevel`), 5 the strongest. */
export const LEVELS = [1, 2, 3, 4, 5];

export const GENDERS: NonNullable<Schemas["PlayerGender"]>[] = ["Male", "Female"];

/** The address of the Club's page for its managers. */
export const clubHref = (clubId: string): string => `/manage/clubs/${clubId}`;

/** The page of a Club's Leagues that have ended, linked from its own. */
export const endedLeaguesHref = (clubId: string): string => `${clubHref(clubId)}/ended-leagues`;

/** The part of the members' page with the addresses pre-approved, for a link to it. */
export const PRE_APPROVED = "pre-approved";

export interface MembersView {
  search: string;
  level?: number;
  gender?: NonNullable<Schemas["PlayerGender"]>;
  offset: number;
}

/** Anything in the query that the page doesn't offer is left out. */
export function membersView({ q, level, gender, offset }: Query): MembersView {
  return {
    search: typeof q === "string" ? q.trim() : "",
    level: LEVELS.find((offered) => String(offered) === level),
    gender: GENDERS.find((offered) => offered === gender),
    offset: pageStart(offset),
  };
}

/** A view as the query `membersView` reads it from. */
export function membersQuery({ search, level, gender, offset = 0 }: Partial<MembersView>): string {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (level) params.set("level", String(level));
  if (gender) params.set("gender", gender);
  if (offset > 0) params.set("offset", String(offset));
  return params.toString();
}

/** The address of a Club's members, searched and filtered like this; everyone, when nothing's asked for. */
export function membersHref(clubId: string, view: Partial<MembersView> = {}): string {
  const query = membersQuery(view);
  return `${clubHref(clubId)}/members${query && `?${query}`}`;
}
