import { notices } from "@/lib/writes/core";
export const levelNotices = notices("level", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "Pick a level from the list.",
    },
    // They left the club while the sheet was open.
    gone: {
      title: "That didn't save",
      description: "They're not in the club any more, so there's no level to give them.",
    },
  },
  done: {
    saved: (name: string) => (
      <>
        Got it! <strong>{name}</strong>&apos;s level is saved.
      </>
    ),
  },
});

export const claimNotices = notices("claim", {
  refused: {
    email: { title: "That email address didn't work", description: "Check it for typos, then try again." },
    "name-already-held": {
      title: "That player wasn't given",
      description:
        "That address already has a player with this name. If they're in the club, tap “They're already a member”. If not, check the address, or ask an Admin.",
    },
    // Removed with the club's past results, or given to someone by another manager, while the page was open.
    gone: { title: "That player wasn't given", description: "They're not waiting to be given any more. Have a look at the list again." },
  },
  done: {
    claimed: (name: string) => (
      <>
        Done! <strong>{name}</strong> is in the club, with their level and past results. They&apos;re theirs as soon as they sign in with
        that address. We don&apos;t email them, so let them know.
      </>
    ),
  },
});

export const linkNotices = notices("link", {
  refused: {
    "not-a-club-member": { title: "Nothing's changed", description: "That member isn't in the club any more. Pick someone else." },
    "same-player-twice": {
      title: "They can't be the same person",
      description: "They're both in one of the past games, so they're two people. Check who you picked.",
    },
    "past-results-overlap": {
      title: "Some games look familiar",
      description:
        "Nothing's changed. One of their past games is already down for that member, in another file or a Social, so it would count twice.",
    },
    gone: { title: "Nothing's changed", description: "That player isn't waiting to be given any more. Have a look at the list again." },
  },
  done: {
    linked: (name: string) => (
      <>
        Got it! <strong>{name}</strong>&apos;s past games are now that member&apos;s. Ratings catch up tonight.
      </>
    ),
  },
});

export const memberWords = {
  title: "Members",
  back: "Back to Manage",
  current: "In the club",
  pager: "members",
  notSignedIn: "Not signed in yet",
  playersOf: (email: string) => `Players of ${email}`,
  unset: "No level or gender yet",
  unclaimed: "From past results, not given to anyone yet",
  pastPlayers: "Players from past results",
  ratings: { doubles: (rating: number) => `Doubles ${rating}`, singles: (rating: number) => `Singles ${rating}` },
  email: (name: string) => `${name}'s email`,
  give: "Give to them",
  giving: "Giving…",
  preApproved: "Pre-approved, no player yet",
  addresses: "Pre-approved addresses",
  withdraw: "Withdraw",
  withdrawLabel: (email: string) => `Withdraw pre-approval for ${email}`,
  pastHint:
    "Players in the club's earlier results who weren't members. They count in the ratings, but can't join a league or a social until you give them to the person, with the address they'll sign in with. If they're already a member under another name, say who.",
  linkHint: (name: string) =>
    `${name}'s past games go to the member you pick, who keeps their own name and level. ${name} then comes off this list. You can't undo this here.`,
  linking: "Saving…",
};
export const levelWords = {
  open: (name: string) => `Level for ${name}`,
  title: (name: string) => `${name}'s level`,
  fallback: "A member's level",
  hint: "Which of this club's socials and coaching they can join: 1 to 5, and 5 is the strongest.",
  notSet: "Not set",
  save: "Save",
  saving: "Saving…",
  doubles: "Doubles rating from results",
  singles: "Singles rating from results",
  guide:
    "We work them out each night from their games, starting at their level. Draws use them once the club switches to ratings, unless a social goes by its own.",
};

export const saveLevelLabel = (name: string): string => `${levelWords.save} ${levelWords.title(name)}`;
