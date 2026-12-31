/** How many counted results a rating needs before it's no longer provisional. */
const SETTLED_RESULTS = 10;

/** Not when the number of results isn't known. */
export const isProvisional = (results: number | null): boolean => results !== null && results < SETTLED_RESULTS;

export const clubRatingsWords = {
  title: "Club ratings",
  back: "Back to Manage",
  guide: `Highest rating first. A player starts at their level. Provisional means fewer than ${SETTLED_RESULTS} results, so that starting level still has a big effect.`,
  counted:
    "Results and dates come from the last calculation. They include past results and social games that count towards this club’s ratings.",
  pending: "Not worked out yet",
  empty: "No players to rate yet.",
  name: "Player",
  level: (level: number | null) => (level === null ? "No level" : `Level ${level}`),
  unclaimed: "From past results",
  rating: "Rating",
  provisional: "Provisional",
  results: "Results",
  latest: "Last counted",
  start: "Starting rating",
  unknown: "We’ll add this tonight",
};
