import type { components } from "@/lib/api/schema";
import { andList } from "@/lib/list";

type Schemas = components["schemas"];
export type LeagueType = Schemas["LeagueType"];
export type LeagueStructure = Schemas["LeagueStructure"];
export type StageRoll = NonNullable<Schemas["StageRoll"]>;
export type StageLengthUnit = Schemas["StageLengthUnit"];
export type StandingsMode = NonNullable<Schemas["StandingsMode"]>;

/** The seven League Types (CONTEXT: League Type), in the order the setup form lists them. */
export const LEAGUE_TYPES: { value: LeagueType; label: string }[] = [
  { value: "SinglesMen", label: "Singles · men" },
  { value: "SinglesWomen", label: "Singles · women" },
  { value: "SinglesMixed", label: "Singles · mixed" },
  { value: "DoublesMen", label: "Doubles · men" },
  { value: "DoublesWomen", label: "Doubles · women" },
  { value: "DoublesMix", label: "Doubles · mixed" },
  { value: "Foursomes", label: "Foursomes" },
];

/** What members read for a League's type. */
export const typeLabel = (type: LeagueType): string => LEAGUE_TYPES.find((option) => option.value === type)?.label ?? type;

/** Only these Types have Teams to pair: a Foursomes Player changes partner every Game. */
export const isDoubles = (type: LeagueType): boolean => type === "DoublesMen" || type === "DoublesWomen" || type === "DoublesMix";

/**
 * Who runs a League, to its Players: "Run by Ada and Bo", or "Run by the
 * club's managers" when it has no manager of its own. A manager with no Player
 * in the Club is "a manager": names, never emails.
 */
export function describeManagers(managers: { name: string | null }[]): string {
  if (managers.length === 0) return "Run by the club's managers";
  const names = managers.map((manager) => manager.name ?? "a manager");
  // Two without a Player read the same: say how many rather than repeat it.
  const unnamed = names.filter((name) => name === "a manager").length;
  const listed = unnamed > 1 ? [...names.filter((name) => name !== "a manager"), `${unnamed} managers`] : names;
  return `Run by ${andList(listed)}`;
}

/** Foursomes is a Division-of-4 rotation, meaningless in a Bracket: the API refuses the pair too. */
export const isValidCombination = (type: LeagueType, structure: LeagueStructure): boolean =>
  !(type === "Foursomes" && structure === "Knockout");

/** The Score format in words, e.g. "Best of 3 sets of 6, tiebreak at 5–5, match tiebreak decider". */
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

/** How long each Stage is, in words: "Calendar month", "2 weeks". */
function describeStageLength({ count, unit }: { count: number; unit: StageLengthUnit }): string {
  if (unit === "Months") return count === 1 ? "Calendar month" : `${count} months`;
  return count === 1 ? "1 week" : `${count} weeks`;
}

/** "Divisional · … · closes automatically" / "Knockout · 2 weeks a round". Bonus points are said; Standard isn't. */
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

/**
 * How a Division's Standings rank, for the setup form and
 * under the ladder. Foursomes has its own rule, games won, and no choice.
 */
export const STANDINGS_MODES: { value: StandingsMode; label: string; rule: string }[] = [
  { value: "Standard", label: "Standard", rule: "Ranked by wins, then games difference, then the results between them." },
  {
    value: "BonusPoints",
    label: "Bonus points",
    rule: "A point a win, a point a game played and one more for playing them all; level on points, then games difference, then the results between them.",
  },
];

/** A Game's Sides, as Team ids: one Team each, or in Foursomes a pair of Players' Teams of one. */
export function sidesOf(game: {
  firstTeamId: string;
  secondTeamId: string;
  firstPartnerTeamId?: string | null;
  secondPartnerTeamId?: string | null;
}): [string[], string[]] {
  return [
    [game.firstTeamId, ...(game.firstPartnerTeamId ? [game.firstPartnerTeamId] : [])],
    [game.secondTeamId, ...(game.secondPartnerTeamId ? [game.secondPartnerTeamId] : [])],
  ];
}

/**
 * The Side `sideNames` names first: Side 1, unless the Game is Foursomes and
 * `mine` is on Side 2. Its score is then shown from Side 2's side too
 * (`formatSets`), so the games read against the right pair.
 */
export function labelledSide(game: Parameters<typeof sidesOf>[0], mine: string[] = []): 1 | 2 {
  const [first, second] = sidesOf(game);
  /** Whether a Team of theirs is on this side. */
  const ours = (side: string[]): boolean => side.some((team) => mine.includes(team));
  return first.length > 1 && !ours(first) && ours(second) ? 2 : 1;
}

/**
 * A Game's two sides in words: "Tom Reid" and "Omar Ali", or in Foursomes "Ann & Bob" and "Cat &
 * Dan". With `mine`, a Foursomes Player's own pair comes first, them first,
 * so the partner is named first after them: "Dan & Ann" and "Bob &
 * Cat"; show its score from `labelledSide`. Team Games keep the ladder's order.
 */
export function sideNames(
  game: Parameters<typeof sidesOf>[0],
  name: (teamId: string) => string,
  mine: string[] = [],
): [first: string, second: string] {
  const [first, second] = sidesOf(game);
  const ordered = labelledSide(game, mine) === 2 ? [second, first] : [first, second];
  /** A side's Teams, with theirs first. */
  const mineFirst = (side: string[]): string[] => [...side].sort((a, b) => Number(mine.includes(b)) - Number(mine.includes(a)));
  /** A side in words, with their Team first: "Ann & Bob". */
  const words = (side: string[]): string => mineFirst(side).map(name).join(" & ");
  return [words(ordered[0]), words(ordered[1])];
}

/** A Game in one line of words, for a sentence: "Tom Reid v Omar Ali". A list uses `Versus`, a title `VersusTitle`. */
export function gameLabel(game: Parameters<typeof sidesOf>[0], name: (teamId: string) => string): string {
  return sideNames(game, name).join(" v ");
}

/**
 * Names a Game's Teams for `sideNames` as it was played: a scored Game's Side whose pair has changed
 * since, by a partner swap, keeps the regulars who played it, so an old Game still says "Ann & Bob" after Bob is
 * swapped for Gus. A pair as it is now keeps `name`'s order, as does a Game still to play, and a Side of two Teams of
 * one (Foursomes), whose Players don't change.
 */
export function regularsThen(
  game: {
    regulars?: string[][] | null;
    firstTeamId: string;
    secondTeamId: string;
    firstPartnerTeamId?: string | null;
    secondPartnerTeamId?: string | null;
  },
  name: (teamId: string) => string,
  players: (teamId: string) => string[],
): (teamId: string) => string {
  const { regulars } = game;
  if (!regulars) return name;
  /** Whether these are the same names, in any order. */
  const same = (a: string[], b: string[]): boolean => [...a].sort().join("\n") === [...b].sort().join("\n");
  /** Which side the Team is, when it's a side by itself; null in a Foursomes Game, where sides are made up of two. */
  const side = (teamId: string): 0 | 1 | null =>
    teamId === game.firstTeamId && !game.firstPartnerTeamId ? 0 : teamId === game.secondTeamId && !game.secondPartnerTeamId ? 1 : null;
  return (teamId: string) => {
    const index = side(teamId);
    const then = index === null ? undefined : regulars[index];
    return then && then.length > 0 && !same(then, players(teamId)) ? then.join(" & ") : name(teamId);
  };
}

/** Teams per Division, as the API's League: 4 unless the Manager says, from 2 to 8. */
export const DIVISION_SIZE = { default: 4, min: 2, max: 8 } as const;

/** A Division's Games in a Stage: every pair once. */
export const gamesIn = (size: number): number => (size * (size - 1)) / 2;

/**
 * As the API's Relegation.Next: the next Stage's Divisions,
 * top first, from this Stage's in their final order. Each Division's first
 * goes up to the bottom of the one above, its last down to the top of the
 * one below; the ends of the ladder stay put, and `joining` Teams start at
 * the bottom of the bottom Division. The close screen previews it.
 */
export function relegate(divisions: string[][], joining: string[]): string[][] {
  const count = divisions.length;
  return divisions.map((division, index) => {
    const up = index > 0 ? division[0] : null;
    const down = index < count - 1 ? division[division.length - 1] : null;
    return [
      ...(index > 0 ? [divisions[index - 1][divisions[index - 1].length - 1]] : []),
      ...division.filter((team) => team !== up && team !== down),
      ...(index < count - 1 ? [divisions[index + 1][0]] : []),
      ...(index === count - 1 ? joining : []),
    ];
  });
}

/**
 * The first day a Player can pick in a Stage: today, or the Stage's first
 * day if that's later. After the Stage's `lastDay`, no day is left, as on a
 * last Stage held up past its League's end.
 */
export const firstPickableDay = (today: string, firstDay: string): string => (today > firstDay ? today : firstDay);
