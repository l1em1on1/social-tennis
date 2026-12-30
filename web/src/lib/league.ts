import type { components } from "@/lib/api/schema";
import { LEAGUE_TYPES } from "@/words/league-setup";
export { LEAGUE_TYPES, STANDINGS_MODES, describeManagers, describeScoreFormat, describeStructure } from "@/words/league-setup";

type Schemas = components["schemas"];
export type LeagueType = Schemas["LeagueType"];
export type LeagueStructure = Schemas["LeagueStructure"];
export type StageRoll = NonNullable<Schemas["StageRoll"]>;
export type StageLengthUnit = Schemas["StageLengthUnit"];
export type StandingsMode = NonNullable<Schemas["StandingsMode"]>;

export const typeLabel = (type: LeagueType): string => LEAGUE_TYPES.find((option) => option.value === type)?.label ?? type;

/** Not Foursomes: a Player there changes partner every Game. */
export const isDoubles = (type: LeagueType): boolean => type === "DoublesMen" || type === "DoublesWomen" || type === "DoublesMix";

/** Foursomes is a Division-of-4 rotation, meaningless in a Bracket: the API refuses the pair too. */
export const isValidCombination = (type: LeagueType, structure: LeagueStructure): boolean =>
  !(type === "Foursomes" && structure === "Knockout");

/** Team ids: one Team each, or in Foursomes a pair of Players' Teams of one. */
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
 * Side 1, unless the Game is Foursomes and `mine` is on Side 2. Its score is
 * then shown from Side 2's side too (`formatSets`), so the games read against
 * the right pair.
 */
export function labelledSide(game: Parameters<typeof sidesOf>[0], mine: string[] = []): 1 | 2 {
  const [first, second] = sidesOf(game);
  const ours = (side: string[]): boolean => side.some((team) => mine.includes(team));
  return first.length > 1 && !ours(first) && ours(second) ? 2 : 1;
}

/**
 * With `mine`, a Foursomes Player's own pair comes first, them first, so the
 * partner is named first after them: "Dan & Ann" and "Bob & Cat"; show its
 * score from `labelledSide`. Team Games keep the ladder's order.
 */
export function sideNames(
  game: Parameters<typeof sidesOf>[0],
  name: (teamId: string) => string,
  mine: string[] = [],
): [first: string, second: string] {
  const [first, second] = sidesOf(game);
  const ordered = labelledSide(game, mine) === 2 ? [second, first] : [first, second];
  const mineFirst = (side: string[]): string[] => [...side].sort((a, b) => Number(mine.includes(b)) - Number(mine.includes(a)));
  const words = (side: string[]): string => mineFirst(side).map(name).join(" & ");
  return [words(ordered[0]), words(ordered[1])];
}

/**
 * For a sentence: "Tom Reid v Omar Ali". A list uses `Versus`, a title
 * `VersusTitle`.
 */
export function gameLabel(game: Parameters<typeof sidesOf>[0], name: (teamId: string) => string): string {
  return sideNames(game, name).join(" v ");
}

/**
 * As the Game was played: a scored Game's Side whose pair has changed since
 * keeps the regulars who played it, so an old Game still says "Ann & Bob" after
 * Bob is swapped for Gus.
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
  const same = (a: string[], b: string[]): boolean => [...a].sort().join("\n") === [...b].sort().join("\n");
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

export const gamesIn = (size: number): number => (size * (size - 1)) / 2;

/**
 * As the API's Relegation.Next. Each Division's first goes up to the bottom of
 * the one above, its last down to the top of the one below; the ends of the
 * ladder stay put, and `joining` Teams start at the bottom of the bottom
 * Division.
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
 * After the Stage's `lastDay`, no day is left, as on a last Stage held up past
 * its League's end.
 */
export const firstPickableDay = (today: string, firstDay: string): string => (today > firstDay ? today : firstDay);
