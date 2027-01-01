export type StatsSort = "player" | "played" | "record" | "games" | "difference";

export const weekStatsWords = {
  title: "This week's stats",
  player: "Player",
  played: "Played",
  playedShort: "P",
  record: "Won, drawn, lost",
  recordShort: "W–D–L",
  games: "Games",
  gamesLabel: "Games won and lost",
  difference: "Games difference",
  differenceShort: "+/−",
  yours: " (yours)",
  guest: "Guest",
  guide: "Played · Won–drawn–lost · Games for and against",
  order: {
    player: { first: "Names from A to Z.", reversed: "Names from Z to A." },
    played: { first: "Most played first.", reversed: "Fewest played first." },
    record: { first: "Most wins first, then games difference.", reversed: "Fewest wins first." },
    games: { first: "Most games won first.", reversed: "Fewest games won first." },
    difference: { first: "Best games difference first.", reversed: "Worst games difference first." },
  } satisfies Record<StatsSort, { first: string; reversed: string }>,
  mostGames: "Most games won",
};

export const socialStatsWords = {
  title: "Social stats",
  back: (name: string) => `Back to ${name}`,
  all: "All time",
  recent: "Last 12 weeks",
  weeks: (count: number) => (count === 1 ? "1 week" : `${count} weeks`),
  results: (count: number) => (count === 1 ? "1 scored game" : `${count} scored games`),
  winRate: (wins: number, played: number) => `${Math.round((100 * wins) / played)}% won`,
  guide: "Each scored game counts once. Draws count as played when working out the percentage won.",
  empty: "No scores yet for this social.",
  emptyRecent: "No scores in the last 12 weeks.",
};
