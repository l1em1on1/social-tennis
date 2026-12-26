/** How Division sizes cut a ladder of Team ids. */
export interface LadderLayout {
  divisions: string[][];
  /** Each Division's first place on the ladder, from 0. */
  starts: number[];
  /** Foursomes: the Teams at the bottom that don't fill a Division. */
  spare: string[];
  /** How many places the Divisions have: the first spare Player's, from 0. */
  placed: number;
  canStart: boolean;
}

export function layOut(ladder: string[], sizes: number[], foursomes: boolean): LadderLayout {
  const starts = sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0));
  const placed = sizes.reduce((sum, size) => sum + size, 0);
  // Foursomes only: Players below the last full Division of 4, to leave out or make up to 4.
  const spare = foursomes ? ladder.slice(placed) : [];
  return {
    divisions: sizes.map((size, index) => ladder.slice(starts[index], starts[index] + size)),
    starts,
    spare,
    placed,
    canStart: foursomes
      ? ladder.length >= 4 && spare.length === 0
      : ladder.length >= 2 && sizes.length > 0 && sizes.every((size) => size >= 2),
  };
}

/** As many Divisions of exactly 4 as `count` fills. */
const fours = (count: number): number[] => Array.from({ length: Math.floor(count / 4) }, () => 4);

/** As evenly as possible, the bigger ones at the bottom. */
export function split(count: number, divisions: number): number[] {
  const parts = Math.min(Math.max(divisions, 1), Math.floor(count / 2));
  if (parts < 1) return [];
  return Array.from({ length: parts }, (_, index) => Math.floor(count / parts) + (index >= parts - (count % parts) ? 1 : 0));
}

/** Into the same number of Divisions as there were, or Foursomes' fours. */
export const resize = (count: number, divisions: number, foursomes: boolean): number[] =>
  foursomes ? fours(count) : split(count, divisions || 1);

interface Spot {
  list: number;
  index: number;
}

/** The ladder's order, once a Team is taken from one of its lists to another. */
export function movedBetween(lists: string[][], from: Spot, to: Spot): string[] {
  const next = lists.map((list) => [...list]);
  const [teamId] = next[from.list].splice(from.index, 1);
  next[to.list].splice(to.index, 0, teamId);
  return next.flat();
}
