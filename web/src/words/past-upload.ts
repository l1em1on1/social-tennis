import type { components } from "@/lib/api/schema";
type Schemas = components["schemas"];
import { notices } from "@/lib/writes/core";

/** What became of a Club's Past results, above its cards: a file the API couldn't read, a save refused, or a save or a removal. */
export const pastResultsNotices = notices("past-results", {
  refused: {
    gone: { title: "Those results are no longer available", description: "Check the club and Social before uploading again." },
    "past-results-overlap": {
      title: "Some games look familiar",
      description:
        "Nothing was saved. Check for the same date, players and score in another file or a Social, then upload a file without those games.",
    },
    file: {
      title: "That file didn't upload",
      // The API's limits: PastResultsWorkbook.MaxBytes, and MaxRows, which counts the rows it refuses too.
      description:
        "Upload the club's spreadsheet as an Excel workbook (.xlsx) up to 1 MB, with a “Doubles results” or a “Singles results” sheet and up to 5,000 rows.",
    },
    "shared-name-not-picked": {
      title: "Those results weren't saved",
      description: "Pick whose results each shared name is. If a new one's shown up, someone with that name has joined the club since.",
    },
    "not-a-club-member": {
      title: "Those results weren't saved",
      description: "Someone you picked isn't in the club any more. Pick who that name is again.",
    },
    "same-player-twice": {
      title: "Those results weren't saved",
      description: "Two names in the same game are down as one person. Check who you picked for each name.",
    },
    invalid: { title: "Those results weren't saved", description: "Pick each player and level from the lists, then save again." },
  },
  done: {
    saved: "All set! Results saved. They'll count tonight, or sooner if you tap the club's round arrow on Admin to recalculate ratings.",
    discarded: "Got it! Nothing from that file was saved.",
    removed:
      "Got it! Results removed. Ratings update tonight, or sooner if you tap the club's round arrow on Admin to recalculate ratings.",
  },
});

export const uploadWords = {
  read: ({ total, from, to }: { total: number; from: string; to: string }) =>
    `${count(total, "result", "results")}, from ${from} to ${to}.`,
  matched: (n: number) => `${count(n, "name matches", "names match")} a player of the club.`,
  newCount: ({ total, description }: { total: number; description: string }) => `${count(total, "name is", "names are")} ${description}.`,
  skipped: (total: number) => `${count(total, "row", "rows")} we couldn't read`,
  row: ({ sheet, row, reason }: { sheet: Schemas["PastResultSheet"]; row: number; reason: Schemas["PastResultRefusalReason"] }) =>
    `${SHEETS[sheet]}, row ${row}: ${REASONS[reason]}`,
  which: (name: string) => `Which ${name}?`,
  level: (level: number) => `Level ${level}`,
  rated: (level: number) => `level ${level}`,
  title: "Past results",
  back: "Back to Admin",
  uploadNew: "Upload new results",
  upload: "Upload results",
  help: "Results from before the club used the app count towards its ratings, in full, matched to members by name. You say who anyone else is before saving.",
  file: "The club's spreadsheet",
  fileHint:
    "An Excel workbook (.xlsx) with a “Doubles results” sheet, a “Singles results” sheet, or both, as the club keeps them, up to 1 MB. We'll show you what we read before anything's saved.",
  reading: "Reading…",
  check: "Check the file",
  unreadable: "No results we could read.",
  unclaimed: "not given to anyone yet",
  noLevel: "no level",
  players: "Names we don't know",
  playerHelp:
    "Say if any of them is already a member, and the results are theirs. Anyone new is added as a player only the club's managers see, who can give them to the person later. Give a new player a level if you know it, and their rating starts there. Left blank, they start where level 3 does.",
  whoHint: (name: string) => `${name}'s results go to the player you pick, who keeps their own name and level.`,
  is: (player: string) => `is ${player}`,
  change: "Change",
  changeLabel: (name: string) => `Change who ${name} is`,
  someoneNew: "They're someone new",
  levelEmpty: "No level",
  checkTitle: "Check before saving",
  newNames: "new to us: say who they are below",
  shared: "More than one player has each of these names. Pick whose results they are.",
  countHint: "Once saved, tonight's ratings count these, in date order with the club's own games.",
  saving: "Saving…",
  saveResults: "Save these results",
  discarding: "Discarding…",
  discard: "Discard",
  saved: "Saved results",
  former: "no longer a player's here, so they count as someone new",
  ambiguous: "More than one member has each of these names now, so we can't tell whose results they are. They count for no one:",
  removeTitle: "Remove the past results?",
  removeResults: "Remove past results",
  removeHint:
    "Tonight's ratings won't count them. Players who have joined or still appear in another file stay. You can upload the file again any time.",
  removing: "Removing…",
  none: "None yet. Upload the club's spreadsheet to count results from before it used the app.",
} as const;
/** Who a name from a file is, as it's asked before saving and on Members. */
export const nameMatchWords = {
  who: (name: string) => `Who is ${name}?`,
  already: "They're already a member",
  alreadyLabel: (name: string) => `They're already a member: ${name}`,
  member: "Member",
  pick: "Pick a member",
  same: "They're the same person",
  levelOf: (name: string) => `${name}'s level`,
  similar: "Similar names",
  others: "Everyone else",
  everyone: "Everyone",
  player: ({ name, email }: Schemas["PastResultNamePlayer"]) => `${name} (${email ?? "from past results"})`,
} as const;

/** As it ends "Doubles results, row 14: …". */
const REASONS: Record<Schemas["PastResultRefusalReason"], string> = {
  PlayerMissing: "a player's missing",
  ScoreMissing: "the score's missing",
  DateMissing: "the date's missing",
  WrongKind: "a cell isn't a name, a number of games or a date",
  SamePersonTwice: "the same name's in twice",
  DateInFuture: "that date hasn't come yet",
  DateTooOld: "it's more than two years old",
};

const SHEETS: Record<Schemas["PastResultSheet"], string> = { Doubles: "Doubles results", Singles: "Singles results" };

const count = (n: number, one: string, many: string): string => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
