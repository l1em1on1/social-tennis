import { pageErrorWords } from "@/words/page-errors";
import { notices } from "@/lib/writes/core";
import { playerNotices, profileWords } from "@/words/profiles";

export const welcomeNotices = notices("welcome", {
  refused: {
    name: { title: "That name didn't work", description: "Type a name of up to 100 characters, without tabs, then try again." },
    // `createPlayer` sends it from any name form. Only a login with no Player has the card, so here it's never seen:
    // the login holds Players by then, and the card has gone.
    "player-limit": playerNotices.words.refused["player-limit"],
  },
});

const ask = "Ask to join";
export const homeWords = {
  join: "Join a club",
  expired: "This link doesn't work any more",
  askManager: "Ask your club's manager for a new one.",
  home: pageErrorWords.home,
  welcome: "Welcome! Who's playing?",
  name: "Your name",
  hint: profileWords.players.add.yourselfHint,
  save: "Save",
  member: "You're all set",
  approval: "Waiting for approval",
  ask,
  askHint: "Ask, and one of the club's managers will take a look.",
  asking: "Asking…",
  title: "Home",
  none: "no scores owed",
  owed: (owed: number) => `${owed} ${owed === 1 ? "score" : "scores"} needed`,
  waiting: "Waiting to join",
  findClub: "Join your club",
  pending: ({ name, waitingOn }: { name: string; waitingOn: string[] }) =>
    `We've passed ${name}'s request to join ${waitingOn.join(" and ")} to the club's manager. Once you're in, your leagues and games show up here.`,
  addSelf: ({ name, email }: { name: string; email: string }) =>
    `Want to play too? Add ${email} to your club on Manage, and ${name} is in straight away. Your leagues and games then show up here.`,
  askLink: (email: string) =>
    `Ask your club's manager for its join link, or to add ${email}. Once you're in, your leagues and games show up here.`,
  manage: "Go to Manage",
  noGames: "No games yet",
  gamesHint: (name: string) =>
    `${name}'s games show up here once a league they're in starts. Ask to join one, or the league's manager can add you.`,
  seeLeagues: "See leagues",
  leagues: "Your leagues",
  already: ({ name, club }: { name: string; club: string }) =>
    `${name} is a member of ${club} already. Your leagues and games are on Home.`,
  passed: ({ name, club }: { name: string; club: string }) =>
    `We've passed ${name}'s request to ${club}'s manager. Once they let you in, your leagues and games show up on Home.`,
  acting: (name: string) => `You're asking as ${name}. To ask for someone else, switch player at the top.`,
  joinClub: (club: string) => `Join ${club}`,
  submit: (club: string) => `${ask} ${club}`,
} as const;
