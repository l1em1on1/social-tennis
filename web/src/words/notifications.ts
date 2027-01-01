import type { NotificationGroup } from "@/lib/notification-groups";

interface SwitchWords {
  label: string;
  hint: { on: string; off: string };
}

const groups: Record<NotificationGroup, SwitchWords> = {
  Games: {
    label: "Games",
    hint: {
      on: "When your game's date is agreed, moved or cleared, its score goes in or changes, or you're picked as a sub or not needed.",
      off: "You won't hear about game dates, scores or being a sub.",
    },
  },
  Socials: {
    label: "Socials",
    hint: {
      on: "When a social you follow opens a week, a new one starts, one needs players, you're invited to a social, you get a place or lose it, you're taken off a list, a week you're on the list for changes, or coaching you're in or a maybe for is called off or back on.",
      off: "You won't hear about weeks opening, new socials, calls for players, invitations, places, changes to a week or coaching that's off.",
    },
  },
  Leagues: {
    label: "Clubs and leagues",
    hint: {
      on: "When a club or league answers a request to join or withdraw, yours or your partner's, or your league starts or moves to a new stage. Under the bell only.",
      off: "You won't hear when you get into a club or league, whether you can withdraw, or when your league starts or moves on.",
    },
  },
  Managing: {
    label: "For managers",
    hint: {
      on: "When someone asks to join a club or league you look after, or to withdraw from a league, or a social you run is short of players.",
      off: "You won't hear when someone asks to join or withdraw, or a social is short of players.",
    },
  },
};

export const notificationWords = {
  title: "Notifications",
  unread: (count: string) => `Notifications, ${count} unread`,
  none: {
    title: "Nothing new",
    description: "News of your games, socials, clubs and leagues shows up here. Pick which ones you get in Profiles.",
  },
  new: "New",
  switches: {
    all: {
      label: "All notifications",
      hint: {
        on: "They show under the bell, at the top. Pick which ones you get below.",
        off: "You won't get any updates. Sign-in links still come.",
      },
    },
    groupsLabel: "Which notifications you get",
    groups,
    ownChanges: {
      label: "Your own changes",
      hint: {
        on: "When you change something as a manager or admin, you get the same news as its players, if you're one of them.",
        off: "You won't hear about changes you make yourself. Turn this on to get the news when you're one of the players.",
      },
    },
    saved: "Got it! Your preference is saved.",
    failed: "That didn't save. Try again.",
  },
};

/** `news` follows "when", as `pushNews` says it. */
export const pushWords = {
  label: "Notifications on this device",
  cant: {
    blocked: "You've blocked notifications for this app. Allow them in your phone or browser's settings, then come back here.",
    "home-screen": "On an iPhone or iPad, add the app to your Home Screen first. Then open it from there and turn this on.",
    none: "This browser can't show notifications. Try your phone.",
  },
  hint: {
    noGroups: "Nothing comes here until you pick something to hear about above.",
    on: (news: string) => `We'll tell you here when ${news}. It won't say who's playing.`,
    off: (news: string) => `Hear when ${news}, even with the app closed.`,
  },
  said: {
    on: (news: string) => `All set! We'll tell you here when ${news}.`,
    onWithNoGroups: "This device is on. Pick something to hear about above, and we'll tell you here.",
    off: "Got it! No more notifications on this device.",
    notAllowed: "They're still off. To turn them on, tap again and allow notifications.",
    failed: "That didn't save. Try again.",
  },
  offer: {
    title: { games: "Know when your game's on", socials: "Know if your social's off", managing: "Know when you're needed" },
    description: (news: string) => `We can tell you on this device when ${news}, even with the app closed. It won't say who's playing.`,
    turnOn: "Turn on notifications",
    dismiss: "No thanks",
    changeLater: "You can change this in Profiles any time.",
  },
};

export function pushNews({ games, socials, clubs }: { games: boolean; socials: boolean; clubs: boolean }): string | null {
  const news = [...(games ? ["your games"] : []), ...(socials ? ["your socials"] : [])];
  const whens = [
    ...(news.length > 0 ? [`there's news of ${news.join(", or of ")}`] : []),
    ...(clubs ? ["someone asks to join a club you look after, or a social you run is short of players"] : []),
  ];
  return whens.length > 0 ? whens.join(", or ") : null;
}
