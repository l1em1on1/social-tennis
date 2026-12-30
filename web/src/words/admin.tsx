import { addAccountWords } from "@/words/add-account";

import { notices } from "@/lib/writes/core";

export const admissionNotices = notices("admission", {
  done: { admitted: addAccountWords.done },
  refused: { invalid: addAccountWords.failed },
});

export const clubNotices = notices("clubs", {
  done: { ratings: "All set! Player and Social ratings recalculated." },
  refused: {
    gone: { title: "Ratings weren't recalculated", description: "We couldn't find that club. Check the list and try again." },
    name: { title: "That club name didn't work", description: "Type a name of up to 200 characters, then try again." },
  },
});

/** A User's roles sheet: the Admin role stays with the only Admin, or one in the app's configuration. */
export const roleNotices = notices("roles", {
  refused: {
    // Whichever of the API's codes it was: `admin-by-setting` or `last-admin`.
    "admin-kept": {
      title: "The Admin role wasn't removed",
      description: "That person is the only Admin, or is an Admin in the app's configuration.",
    },
  },
});

/** The page offers none of these Users for removal, so a refusal means the list changed underneath it: one set of words. */
const userKept = {
  title: "That user wasn't removed",
  description: "They're you, the only Admin, or an Admin in the app's configuration.",
};

export const removalNotices = notices("removal", {
  refused: { "own-account": userKept, "admin-by-setting": userKept, "last-admin": userKept, "user-kept": userKept },
});

export const adminWords = {
  clubName: "Club name",
  inClub: (name: string) => ` in ${name}`,
  matching: (search: string) => ` matching “${search}”`,
  clubs: "Clubs",
  noClubs: "No clubs yet",
  createHint: "Create the club so players can ask to join it.",
  of: (club: string) => ` of ${club}`,
  renameClub: (name: string) => `Rename ${name}`,
  rename: "Rename",
  save: "Save name",
  recalculating: "Recalculating…",
  recalculate: "Recalculate ratings",
  forClub: (club: string) => ` for ${club}`,
  create: "Create a club",
  submit: "Create club",
  title: "Admin",
  badSearch: "That search didn't work",
  searchHint: "Search with letters, numbers, spaces and punctuation.",
  users: "Users",
  help: " Admins manage every club, and can do everything on this page. A change takes effect straight away. Removing someone deletes their account; their players stay in results as “Former player”.",
  order: " Those who haven’t signed in yet, then managers and admins.",
  empty: "No users on this page.",
  noMatches: ({ search, inClub }: { search: string; inClub: string }) => `No one matches “${search}”${inClub}.`,
  noMembers: (inClub: string) => `No users${inClub}.`,
  noUsers: "No users yet.",
  clear: "Clear search",
  hide: "Hide members",
  show: "Show all",
  find: "Find a user",
  findHint: "Part of an email address or a player's name.",
  club: "Club",
  clubHint: "Its players, those asking to join, and whoever manages it.",
  all: "All clubs",
  you: " (you)",
  noPlayer: "No player yet",
  manager: "Manager",
  unsigned: "Not signed in yet",
  roles:
    "A club's managers approve who joins it and run its leagues. An Admin manages every club, can create clubs, and can change anyone's roles, including yours.",
  configured: "An Admin in the app's configuration. That can only be changed where the app is deployed.",
  saving: "Saving…",
  grant: "Make admin",
  ofUser: (user: string) => ` of ${user}`,
  revoke: "Remove admin",
  last: "The only Admin. Make someone else an Admin first.",
  removing: "Removing…",
  from: (user: string) => ` from ${user}`,
  confirmRemove: (email: string) => `Remove ${email}?`,
  removeUser: (email: string) => `Remove ${email}`,
  consequences:
    "Their players show as “Former player” in results, so nobody else's scores change. They leave their clubs, and their sign-in ends. They can sign up again with this email, as a new account. This can't be undone.",
  remove: "Remove user",
  firstClub: "Create a club first, then you can make someone its manager.",
  removeRole: "Remove",
  asManager: ({ club, user }: { club: string; user: string }) => ` as manager of ${club} (${user})`,
  makeManager: "Make manager",
  ofClub: ({ club, user }: { club: string; user: string }) => ` of ${club} (${user})`,
} as const;
