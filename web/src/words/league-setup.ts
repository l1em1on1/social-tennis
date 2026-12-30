import type { components } from "@/lib/api/schema";
import type { LeagueType, LeagueStructure, StageRoll, StageLengthUnit, StandingsMode } from "@/lib/league";
import { andList } from "@/lib/list";
type Schemas = components["schemas"];
export const LEAGUE_TYPES: { value: LeagueType; label: string }[] = [
  { value: "SinglesMen", label: "Singles · men" },
  { value: "SinglesWomen", label: "Singles · women" },
  { value: "SinglesMixed", label: "Singles · mixed" },
  { value: "DoublesMen", label: "Doubles · men" },
  { value: "DoublesWomen", label: "Doubles · women" },
  { value: "DoublesMix", label: "Doubles · mixed" },
  { value: "Foursomes", label: "Foursomes" },
];

/** A manager with no Player in the Club is "a manager": names, never emails. */
export function describeManagers(managers: { name: string | null }[]): string {
  if (managers.length === 0) return "Run by the club's managers";
  const names = managers.map((manager) => manager.name ?? "a manager");
  // Two without a Player read the same: say how many rather than repeat it.
  const unnamed = names.filter((name) => name === "a manager").length;
  const listed = unnamed > 1 ? [...names.filter((name) => name !== "a manager"), `${unnamed} managers`] : names;
  return `Run by ${andList(listed)}`;
}

export function describeScoreFormat({ gamesPerSet, setsPerGame, matchTiebreakDecider }: Schemas["ScoreFormat"]): string {
  const bestOfThree = setsPerGame === 3;
  return [
    `${bestOfThree ? "Best of 3 sets" : "One set"} of ${gamesPerSet}`,
    `tiebreak at ${gamesPerSet - 1}–${gamesPerSet - 1}`,
    bestOfThree && matchTiebreakDecider ? "match tiebreak decider" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function describeStageLength({ count, unit }: { count: number; unit: StageLengthUnit }): string {
  if (unit === "Months") return count === 1 ? "Calendar month" : `${count} months`;
  return count === 1 ? "1 week" : `${count} weeks`;
}

/** Bonus points are said; Standard isn't. */
export function describeStructure(league: {
  structure: LeagueStructure;
  stageRoll: StageRoll | null;
  stageLength: { count: number; unit: StageLengthUnit };
  divisionSize?: number | null;
  standingsMode?: StandingsMode | null;
}): string {
  const length = describeStageLength(league.stageLength).toLowerCase();
  if (league.structure === "Knockout") return `Knockout · ${length} a round`;
  const divisions = league.divisionSize ? ` · Divisions of ${league.divisionSize}` : "";
  const points = league.standingsMode === "BonusPoints" ? " · Bonus points" : "";
  return `Divisional${divisions}${points} · ${length} Stages · ${league.stageRoll === "Automatic" ? "closes automatically" : "Manager closes"}`;
}

/** Foursomes has its own rule, games won, and no choice. */
export const STANDINGS_MODES = [
  { value: "Standard", label: "Standard", rule: "Ranked by wins, then games difference, then the results between them." },
  {
    value: "BonusPoints",
    label: "Bonus points",
    rule: "A point a win, a point a game played and one more for playing them all; level on points, then games difference, then the results between them.",
  },
] as const satisfies readonly { value: StandingsMode; label: string; rule: string }[];

export const leagueSetupWords = {
  failed: "That league wasn't created",
  fix: "Fix the fields marked below and try again.",
  creating: "Creating…",
  create: "Create League",
  fixedFormat: "The type and format can't be changed after the League is created.",
  name: "Name",
  nameHint: "As players will see it.",
  type: "Type",
  knockoutHint: "Foursomes is played in Divisions only, so it isn't offered for Knockout.",
  structure: "Structure",
  ladder: "Divisional ladder",
  knockout: "Knockout",
  foursomesHint: "Foursomes is a Division of 4 rotating partners, so it can't be Knockout.",
  ladderHint: "Divisions move up and down at the end of every Stage.",
  bracketHint: "A Bracket; each round gets one Stage to play its Games.",
  starts: "Starts",
  ends: "Ends",
  divisionLength: "Stage length (how often Divisions move)",
  roundLength: "Stage length (time for each round)",
  stageLength: "Stage length",
  unit: "Stage length unit",
  months: "Calendar months",
  weeks: "Weeks",
  divisionSize: "Teams per Division",
  divisionSizeHint:
    "Everyone in a Division plays everyone else once a Stage. At the start you can make a Division a Team bigger or smaller.",
  standings: "Standings",
  roll: "When a Stage ends",
  manual: "I close it",
  automatic: "Closes automatically",
  manualHint: "Scores stay editable until you close the Stage.",
  automaticHint: "It closes on its end date, once nothing is waiting for you.",
  gamesPerSet: "Games per set",
  sets: "Sets",
  oneSet: "One set",
  bestOfThree: "Best of 3",
  decider: "Match tiebreak decider",
  deciderHint: "At one set all, play first to 10 points instead of a third set.",
  format: "Format:",
  subs: "Subs allowed",
  subsHint: "If a player can't make a game, someone from the club can play it for them. You can change this any time.",
  confirm: "The other side confirms each score",
  confirmHint: "A score counts straight away. The other side has 3 days to confirm it or say what they have. You can change this any time.",
} as const;

export const typeLabel = (type: LeagueType): string => LEAGUE_TYPES.find((option) => option.value === type)?.label ?? type;
