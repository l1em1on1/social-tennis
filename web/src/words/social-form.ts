import { courtCount } from "@/words/social-courts";
import { socialDrawWords } from "@/words/social-draw";

const social = { saving: "Saving…", refused: "That didn't save" };

/** What differs between a new social's form, a change to one, and a change to a week. */
export const socialFormModeWords = {
  create: { refused: "That social wasn't created", rounds: "Each week:", saving: "Creating…", save: "Create social" },
  edit: { ...social, rounds: "Each week:", save: "Save the settings" },
  week: { ...social, rounds: "This week:", save: "Save this week" },
};

const courtOrder = "Played in this order: the first is the top court, and a singles court comes after the doubles.";

export const socialFormWords = {
  fix: "Fix the fields marked below and try again.",
  weekStarted: "This week has started, so it stays as it is now.",
  name: "Name",
  nameHint: "As members will see it.",
  day: "Day",
  dayHint: "It's played every week on this day, which can't change later.",
  pickDay: "Pick a day…",
  starts: "Starts",
  ends: "Ends",
  round: "Round (minutes)",
  roundHint: "How long each round of the draw lasts.",
  courtOrder,
  socialCourtOrder: `${courtOrder} You can change any week's, up to its start.`,
  rounds: ({ rounds, minutes, courts, places }: { rounds: number; minutes: number; courts: number; places: number }) =>
    `${socialDrawWords.rounds(rounds)} of ${minutes} minutes, on ${courtCount(courts)}, for up to ${places} players.`,
  editReach: "Changes reach every week still to come, except what a week changed for itself. Weeks already played keep what they had.",
  weekReach: "Only this week changes. Set anything back to the social's, and it follows the social again.",
  dayStays: "The day can't change after the social is created. Everything else can.",
  format: "How the games are drawn",
  riverStart: "Round 1",
  singles: "Singles",
  audience: "Who it's for",
  noLevel: "A player with no level can't reply to a social for some levels only.",
  gender: "For",
  genderUnset: "Someone whose gender isn't set can still reply, and you'll see it's not set.",
  invitationOnly: "Invitation only",
  invitationHint: "Only the members you invite see it and can reply, whatever their level or gender. You invite them from its page.",
  uninvitedLeave: "Anyone not invited comes off the weeks still to come.",
  keepScores: "Keep scores",
  keepScoresHint: "Each game takes a score, in games per side, like 6–4.",
  ratingWeight: "How much its games count toward ratings",
  pastGames: "A change reaches its past games too.",
  ownRatings: "Draw by this social's own ratings",
  ownRatingsHint:
    "We work them out each night from its doubles results alone, past ones included. Anyone with fewer than 10 doubles games here goes by the club's doubles rating or their level.",
  showRatings: "Show members this social's ratings",
  showRatingsHint:
    "Everyone who can see its lists sees each player's rating here. It gives a rough idea of their level. Left off, only those who run the social see it.",
  note: "Note for this week (optional)",
  noteHint: "Members see it with the week: which courts, say, or anything different.",
};
