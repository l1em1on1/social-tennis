import { notices } from "@/lib/writes/core";

const noLevel = "Not set yet";

const gender = { Male: "Male", Female: "Female" };

export const profileWords = {
  title: "Profiles",
  players: {
    title: "Your players",
    none: {
      title: "No players yet",
      description: "Add yourself to join clubs and leagues. If you only run leagues, you don't need one.",
    },
    noGender: "No gender yet",
    gender,
    acting: "Playing as",
    playAs: (firstName: string) => `Play as ${firstName}`,
    edit: { word: "Edit", title: (name: string) => `Edit ${name}`, nameLabel: "Name", submit: "Save" },
    add: {
      title: "Add a player",
      yourself: "Add yourself",
      another: "Add another player",
      nameLabel: "Name",
      yourselfHint: "It's the name other players see on ladders and scores.",
      anotherHint: "For someone you look after, such as a child. They play from your login.",
      submit: "Add player",
    },
  },
  clubs: {
    label: (player: string) => `${player}'s clubs`,
    none: "Not in a club yet",
    memberOf: (club: string) => `Member of ${club}`,
    waitingFor: (club: string) => `Waiting to join ${club}`,
    level: (level: number) => `Level ${level}`,
    leave: {
      word: "Leave",
      trigger: (club: string) => `Leave ${club}`,
      title: (club: string) => `Leave ${club}?`,
      warning: ({ player, club }: { player: string; club: string }) =>
        `${player} won't be a member of ${club} any more. Coming back may mean asking a manager again.`,
      submit: "Leave club",
      pending: "Leaving…",
    },
    cancel: { submit: "Cancel request", label: (club: string) => `Cancel request to join ${club}`, pending: "Cancelling…" },
  },
  account: { title: "Account", signedInAs: (email: string) => `Signed in as ${email}`, logOut: "Log out", loggingOut: "Logging out…" },
};

export const playerFormWords = {
  gender: {
    label: "Plays as",
    hint: "For men's, women's and mixed leagues.",
    newPlayerHint: "For men's, women's and mixed leagues. It can wait: change it any time in Profiles.",
    none: "Not set",
    options: gender,
  },
  level: {
    label: "Level",
    none: noLevel,
    atClub: ({ club, level }: { club: string; level: number | null }) => `${club}: ${level ?? noLevel}`,
    hint: "Each club sets its own, from 1 to 5.",
  },
  pending: "Saving…",
};

export const usualWeekWords = {
  title: "Your usual week",
  linkHint: "The times you can normally play each day",
  backToAvailability: "Back to your availability",
  backToProfiles: "Back to Profiles",
  whose: (player: string) => `${player} · for all your leagues`,
  intro:
    "When can you usually play? Set your times for each day and we'll use them whenever you pick days in a league. You can always change a single day.",
  anyTime: "Any time",
  window: "From – to",
  submit: "Save my week",
  pending: "Saving…",
};

export const playerNotices = notices("players", {
  refused: {
    name: {
      title: "That didn't save",
      description: "A name can't be blank, over 100 characters, or have a tab in it. Pick a gender from the list.",
    },
    // The login holds as many Players as one may add; a Manager can still add more.
    "player-limit": {
      title: "That's as many players as you can add yourself",
      description: "Ask your club's manager to add anyone else.",
    },
  },
});

export const weekNotices = notices("week", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "One of your times is missing or ends before it starts. Fix it and try again.",
    },
  },
  done: { saved: "All set! Days you've picked will use these times, except any you changed." },
});
