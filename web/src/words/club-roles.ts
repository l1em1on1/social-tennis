import type { components } from "@/lib/api/schema";

export const ROLE_NAMES: Record<components["schemas"]["ClubRoleKind"], string> = {
  Manager: "Manager",
  LeagueManager: "League manager",
  SocialManager: "Social manager",
  CoachingManager: "Coaching manager",
};
