import type { components } from "@/lib/api/schema";
import { notices } from "@/lib/writes/core";

const failed = "The Stage didn't close";
const changed = {
  title: failed,
  description:
    "Things moved while you were looking, like a score coming in, a team moving to another division, or a team waiting for a place going. Here's how it stands now. Check it and close again.",
};

export const closeNotices = notices("close", {
  refused: {
    "standings-changed": changed,
    "league-changed": changed,
    "stage-queue-not-empty": { title: "A game still needs settling", description: "Settle it below, then close the Stage." },
    // A doubles Team's partner leaves at this close: the Manager names the new one, takes it back, or withdraws.
    "partner-leaving": {
      title: failed,
      description: "A team's partner leaves at this close. Name the new partner below, or take it back.",
    },
  },
});

export const stageCloseWords = {
  title: "Close the Stage",
  back: "Back to the league",
  heading: (number: number) => `Close Stage ${number}`,
  dates: ({ dates, end, heldUp }: { dates: string; end: string; heldUp: boolean }) =>
    heldUp ? `${dates}. It ended on ${end}.` : `${dates}. It runs to ${end}: closing early is fine.`,
  partnersFirst: "Name the new partners first",
  leaving: "Partners leaving",
  replacePartner:
    "A partner leaves each of these teams at this close. Name who takes their place, take it back if they're staying, or withdraw the team on the league's page.",
  leavingList: "Partners leaving at the close",
  partner: "Name the new partner",
  settle: "Settle these first",
  settleHint: "A Stage closes only when every game has a score or is marked not played, so nobody moves on a missing result.",
  disputed: "Scores not agreed",
  disputeHint: "The two sides have different scores for these. Open each one and pick the right score.",
  games: ({ games, mark }: { games: number; mark?: components["schemas"]["TieMarkPlace"] }) =>
    `${games} games${mark ? ` · the players say ${mark === "Up" ? "up" : "down"}` : ""}`,
  points: (points: number) => `${points} pts`,
  failed,
  replaced: "replaced",
  leaves: "leaves",
  last: (end: string) => `This is the League's last Stage: it ended on ${end}. Closing it ends the League, and nobody moves.`,
  divisions: "Divisions",
  short: (division: { number: number; size: number }) =>
    `Division ${division.number} would have ${division.size === 0 ? "no Teams" : "one Team"}`,
  none: "Nobody is waiting for a place: add a Team to the league on its page first, then come back to close the Stage.",
  replace: "A Division needs at least 2: name a Team waiting for a place to take a withdrawn Team's place there.",
  freeTeam:
    "A Division needs at least 2, and every Team waiting is joining or taking another place: untick a joining Team, or change a pick, to name it here.",
  nobody: "Nobody is waiting for a place",
  few: ({ players, places }: { players: number; places: number }) => `Only ${players} waiting for ${places} places`,
  add: "Add a player to the league on its page first, then come back to close the Stage.",
  closing: "Closing…",
  endLeague: (stageNumber: number) => `Close Stage ${stageNumber} and end the League`,
  next: (stageNumber: number) => `Close Stage ${stageNumber} and open Stage ${stageNumber + 1}`,
  division: (number: number) => `Division ${number}`,
  order: (number: number) => `Division ${number} order`,
  tied: "tied",
  up: (name: string) => `Move ${name} up`,
  down: (name: string) => `Move ${name} down`,
  ties: "The highlighted Teams are tied, and the tie decides who moves: put them in the order you decide.",
  to: "to",
  stays: "stays",
  playerPlaces: "Places left by withdrawn players",
  teamPlaces: "Places left by withdrawn Teams",
  playerHint: "Name a player waiting for a place to take each one, so the Division stays 4.",
  teamHint:
    "A Team waiting for a place can take each one, moving up or down as the withdrawn Team would have. Otherwise the Division is one smaller.",
  place: (name: string) => `${name}'s place`,
  chosen: ({ name, nextStageNumber, to }: { name: string; nextStageNumber: number; to: number }) =>
    `${name} starts Stage ${nextStageNumber} in Division ${to}.`,
  destination: (to: number) => `In Division ${to} next Stage.`,
  pick: "Pick a player",
  nobodyChosen: "Nobody: the Division is one smaller",
  waiting: "Teams waiting for a place",
  ticked: ({ nextStageNumber, lastDivision }: { nextStageNumber: number; lastDivision: number }) =>
    `Ticked Teams start Stage ${nextStageNumber} at the bottom of Division ${lastDivision}.`,
  stage: (number: number) => `Stage ${number}`,
  starts: "Starts",
  startHint: ({ stageNumber, end }: { stageNumber: number; end: string }) =>
    `From the day after Stage ${stageNumber} ends (${end}) or later.`,
  end: "Ends",
  endHint: (end: string) => `The League ends on ${end}.`,
} as const;
