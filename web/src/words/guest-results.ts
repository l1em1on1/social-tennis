import { notices } from "@/lib/writes/core";

export const guestWords = {
  former: "Linked games for former members",
  formerHint: "This player has left the club. You can still undo a link if it was a mistake.",
  title: "Guest results",
  open: (name: string) => `Guest results for ${name}`,
  back: "Back to Members",
  explain:
    "Choose only games this player played as a guest. The original draw stays as recorded. Stats change straight away and ratings update at the next calculation.",
  linked: "Linked games",
  find: "Find guest games",
  label: "Guest name",
  hint: "Search with all or part of the name used that week.",
  empty: "No matching guest games to link.",
  none: "No games linked yet.",
  forgotten: "Guest",
  game: (round: number, court: string, place: number) => `Round ${round} · ${court} · place ${place}`,
  review: "Review selection",
  confirm: (name: string, undo: boolean) => (undo ? `Remove these games from ${name}’s stats?` : `Did ${name} play these games?`),
  link: "Link games",
  undo: "Undo links",
  saving: "Saving…",
  page: "guest results",
  searchError: { title: "Check the guest name", description: "Try a shorter name without line breaks." },
  saved: "Games linked. Ratings will update at the next calculation.",
  removed: "Links removed. The original guest results are back in the stats.",
  refused: { title: "No links changed", description: "Check the games again. Someone can only play once in each round." },
};

export const guestNotices = notices("guest-credit", {
  done: { linked: guestWords.saved, removed: guestWords.removed },
  refused: { "list-changed": guestWords.refused },
});
