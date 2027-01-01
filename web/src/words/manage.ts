type Holder = { email: string; club: string };
export const manageWords = {
  empty: "No clubs yet",
  emptyHint: "An Admin sets up the club.",
  other: "Your other clubs",
  members: "Members",
  asking: "Asking to join",
  approved: "Pre-approved",
  counts: "Who's in the club",
  link: "Join link",
  share: "Share it in the club's chat or by email.",
  managers: "Managers",
  chooseRole: "Remove which role?",
  addSomeone: "Add someone",
  email: "Their email address",
  name: "Name (optional)",
  add: "Add",
  offTitle: "Turn off the join link?",
  off: "Turn it off",
  toggle: "People can ask to join with a link",
  enabled: "You approve whoever asks, at the top of this page. Turn it off, and this link stops working for good.",
  disabled: "Turn it on to get a link to share: whoever opens it can ask to join.",
  resetTitle: "Reset the join link?",
  resetConfirm: "Reset it",
  resetting: "Resetting…",
  reset: "Reset link",
  ratings: "Ratings",
  switching: "Switching…",
  levels: "Go by levels",
  results: "Use ratings from results",
  roles:
    "Managers run the club, and an Admin chooses them. League managers create leagues, and run those they create or are given. Social managers create socials, and run those they create or are given. Coaching managers look after the coaching.",
  offHint: "The link you've shared stops working for good. Turn it on again later, and you get a new link to share.",
  resetHint:
    "You get a new link, and the one you've shared stops working. Anyone who still has the old one needs the new one to ask to join.",
  resultsHint:
    "Social draws and the order we suggest when a league starts use the ratings we work out from results each night, starting at each member's level. A singles league goes by singles ratings, and everything else by doubles ones. A social can go by its own ratings instead, in its settings.",
  levelsHint:
    "Social draws and the order we suggest when a league starts go by each member's level, unless a social goes by its own ratings. We also work out a doubles and a singles rating from their results each night, shown on each member's sheet under Members. Switch once they look right.",
  rolesOf: (email: string) => `Roles of ${email}`,
  linkLabel: (club: string) => `Link to ask to join ${club}`,
  approve: (name: string) => `Approve ${name}`,
  decline: (name: string) => `Decline ${name}`,
  confirm: (role: string) => `Remove as ${role}`,
  removeRole: (email: string) => `Remove a role from ${email}`,
  remove: ({ email, role }: { email: string; role: string }) => `Remove ${email} as ${role}`,
  removeTitle: (role: string) => `Remove as ${role}?`,
  removeOne: ({ email, club }: Holder) =>
    `${email} won't do that job at ${club} any more. They keep the roles you don't remove. Give it back, and they pick up where they left off.`,
  removeOnly: {
    LeagueManager: ({ email, club }: Holder) =>
      `${email} won't create or run leagues at ${club} any more. Give the role back, and they run the same ones again.`,
    SocialManager: ({ email, club }: Holder) =>
      `${email} won't create or run socials at ${club} any more. Give the role back, and they run the same ones again.`,
    CoachingManager: ({ email, club }: Holder) =>
      `${email} won't look after the coaching at ${club} any more. Give the role back, and they can do it again.`,
  },
};
