import type { components } from "@/lib/api/schema";

export const ROLE_NAMES: Record<components["schemas"]["ClubRoleKind"], string> = {
  Manager: "Manager",
  LeagueManager: "League manager",
  SocialManager: "Social manager",
  CoachingManager: "Coaching manager",
};

export const grantRole = (role: keyof typeof ROLE_NAMES): string => `Make ${ROLE_NAMES[role].toLowerCase()}`;
export const roleAccount = ({ club, email }: { club: string; email: string }): string => `of ${club} (${email})`;
