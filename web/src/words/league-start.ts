import { notices } from "@/lib/writes/core";

/** Why a League didn't start, above the Start screen. */
export const startNotices = notices("start", {
  refused: {
    // Someone was added, paired or removed since the screen proposed its ladder: it reloads with the new proposal.
    "league-changed": {
      title: "The league didn't start",
      description:
        "Things moved while you were looking: someone was added, paired or removed, so nothing started. Here's the ladder as it is now.",
    },
    invalid: { title: "That ladder didn't work", description: "Put at least two on the ladder, each once." },
  },
});

const divisionCount = (count: number): string => `${count} ${count === 1 ? "Division" : "Divisions"}`;

export const leagueStartWords = {
  title: "Start the league",
  started: "This league has already started.",
  knockout: "Starting a knockout league isn't built yet.",
  back: (name: string) => `Back to ${name}`,
  heading: (name: string) => `Start ${name}`,
  cannotStart: "This league can't start",
  proposed: ({ byJoinTime, foursomes, divisionSize }: { byJoinTime: boolean; foursomes: boolean; divisionSize: number }) => {
    const order = byJoinTime ? "in the order players joined" : "by rating, then the order players joined";
    return foursomes
      ? `Proposed ${order}, in Divisions of 4. Move anyone up or down, or leave them out, then confirm.`
      : `Proposed ${order}, in Divisions of about ${divisionSize}. Move anyone up or down, leave them out, or change where the Divisions split, then confirm.`;
  },
  shortTeams: "Not enough teams yet",
  shortPlayers: "Not enough players yet",
  needPairs: "A ladder needs at least two teams. Pair the players without a partner first.",
  needPlayers: "A ladder needs at least two on it. Approve requests or add players first.",
  ladder: "Starting ladder",
  foursomesSize: "4 Players · 3 Games",
  sort: "Drag or tap to sort",
  starting: "Starting…",
  submit: "Confirm and start",
  ready: "Starting makes Stage 1's Games. After that, the ladder only changes as results move people.",
  foursomesMinimum: "A Foursomes ladder is Divisions of 4 players, with no one sitting out: it needs a multiple of 4.",
  minimum: "A ladder needs at least two on it, and every Division at least two.",
  fewer: "Fewer Divisions",
  divisionCount,
  more: "More Divisions",
  divisionName: (number: number) => `Division ${number}`,
  divisionNote: ({ teams, games }: { teams: number; games: number }) =>
    `${teams} ${teams === 1 ? "Team" : "Teams"} · ${games} ${games === 1 ? "Game" : "Games"}`,
  place: ({ name, place }: { name: string; place: number }) => `${name}, place ${place}`,
  leave: "Leave out",
  leaveNamed: (name: string) => `Leave out ${name}`,
  lineUp: (division: number) => `Move the line between Division ${division + 1} and ${division + 2} up`,
  lineDown: (division: number) => `Move the line between Division ${division + 1} and ${division + 2} down`,
  moveLine: "Move line",
  unplaced: "Not in a Division",
  spare: (count: number) => `leave out ${count}, or add ${4 - count} more`,
  add: (count: number) => `add ${4 - count} more`,
  onLadder: "On the ladder",
  tooFew: "a Division needs at least two",
  leftOut: "Left out",
  leftOutHint: "in the league, without a place",
  restore: "Put back",
  restoreNamed: (name: string) => `Put back ${name}`,
  stageDates: "Stage 1 runs",
  foursomesGames: "Each Division plays 3 games by then, everyone partnering each of the others once.",
  divisionGames: "Everyone in a Division plays everyone else in it once by then.",
  leftOutHelp: "Anyone left out stays in the league without a place on the ladder. You can still remove them afterwards.",
  removes: "Starting removes",
  unpaired: "from the league: they have no partner. They can ask to join again.",
  requests: (count: number) =>
    `${count === 1 ? "1 join request is" : `${count} join requests are`} still waiting. They don't hold up the start: they stay as reserves, and anyone you approve later joins without a place on the ladder.`,
  outside: "not in a Division",
  moved: ({ name, from, to, where }: { name: string; from: number; to: number; where: string }) =>
    `${name} moved ${to < from ? "up" : "down"} to place ${to + 1}, ${where}.`,
  picked: ({ name, index }: { name: string; index: number }) => `${name} picked, at place ${index + 1}. Now tap where they go.`,
  resized: ({ division, next }: { division: number; next: number[] }) =>
    `Division ${division} now has ${next[division - 1]}, Division ${division + 1} has ${next[division]}.`,
  resplit: (sizes: number[]) => `${divisionCount(sizes.length)}: ${sizes.join(", ")}.`,
  removed: (name: string) => `${name} left out.`,
  restored: (name: string) => `${name} put back, at the bottom of the ladder.`,
} as const;
