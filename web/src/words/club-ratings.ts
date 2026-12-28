export const clubRatingsWords = {
  title: "Club ratings",
  back: "Back to Manage",
  guide: "Highest rating first. A player starts at their level. With few results, that starting level still has a big effect.",
  counted:
    "Results and dates come from the last calculation. They include past results and social games that count towards this club’s ratings.",
  pending: "Not worked out yet",
  empty: "No players to rate yet.",
  name: "Player",
  level: (level: number | null) => (level === null ? "No level" : `Level ${level}`),
  unclaimed: "From past results",
  rating: "Rating",
  results: "Results",
  latest: "Last counted",
  start: "Starting rating",
  unknown: "We’ll add this tonight",
};
