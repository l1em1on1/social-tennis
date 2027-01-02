/** How many counted results a rating needs before it's no longer provisional. */
const SETTLED_RESULTS = 10;

/** Not when the number of results isn't known. */
export const isProvisional = (results: number | null): boolean => results !== null && results < SETTLED_RESULTS;

export const clubRatingsWords = {
  title: "Club ratings",
  back: "Back to Manage",
  guide: `Highest doubles rating first. Everyone has one rating for doubles and one for singles, and both start at their level. Provisional means fewer than ${SETTLED_RESULTS} results of that kind, so that starting level still has a big effect.`,
  counted:
    "Each rating counts its own kind of game in full and the other kind for half. Results and dates are for its own kind, from the last calculation. They include past results, and the social games and challenges that count towards this club’s ratings.",
  pending: "Not worked out yet",
  empty: "No players to rate yet.",
  name: "Player",
  level: (level: number | null) => (level === null ? "No level" : `Level ${level}`),
  unclaimed: "From past results",
  doubles: "Doubles",
  singles: "Singles",
  provisional: "Provisional",
  results: (results: number) => (results === 0 ? "No results" : `${results} ${results === 1 ? "result" : "results"}`),
  latest: "Latest ",
  unknown: "We’ll add this tonight",
};
