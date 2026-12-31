import type { components } from "@/lib/api/schema";

export const ROLE_NAMES: Record<components["schemas"]["ClubRoleKind"], string> = {
  Manager: "Manager",
  LeagueManager: "League manager",
  SocialManager: "Social manager",
  CoachingManager: "Coaching manager",
};

export const grantRole = (role: keyof typeof ROLE_NAMES): string => `Make ${ROLE_NAMES[role].toLowerCase()}`;
export const roleAccount = ({ club, email }: { club: string; email: string }): string => `of ${club} (${email})`;

const socialRole = "A social manager does the same for its socials.";
const roleLimit = "None of them manages the club or its members.";
export const memberActionWords = {
  roleLimit,
  socialRole,
  role: "Role",
  roleFor: (who: string) => `Role for ${who}`,
  aboutRoles: (club: string) =>
    `A league manager creates leagues at ${club}, and runs those they create or are given. ${socialRole} A coaching manager looks after its coaching. ${roleLimit}`,
  saving: "Saving…",
  remove: "Remove",
  removePlayer: (name: string) => `Remove ${name}`,
  confirmTitle: (name: string) => `Remove ${name}?`,
  consequence: ({ name, club }: { name: string; club: string }) =>
    `${name} won't be a member of ${club} any more. They can ask to join again.`,
  removing: "Removing…",
  confirm: "Remove from club",
};
