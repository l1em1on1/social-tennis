/**
 * What's wrong with a Score, message for message as the API's `ScoreRules` says it: change both together. A set's
 * `games` are how many win it.
 */

interface Race {
  /** What's being played: `tiebreak` or `matchTiebreak`. */
  name: string;
  /** The points that win it. */
  target: number;
}

export const scoreRuleWords = {
  tiebreak: "tiebreak",
  matchTiebreak: "match tiebreak",
  firstTo: ({ name, target }: Race) => `A ${name} is first to ${target} points.`,
  overshot: ({ name, target }: Race) => `Past ${target}, a ${name} ends as soon as someone is 2 points clear.`,
  lead: ({ name, target }: Race) => `A ${name} needs a 2-point lead, like ${target}–${target - 2} or ${target + 1}–${target - 1}.`,
  matchTiebreakPoints: "A match tiebreak's points are its score: it has no tiebreak of its own.",
  tooManyGames: (games: number) => `A set ends at ${games} games.`,
  tiebreakMissing: (games: number) => `A ${games}–${games - 1} set was won on a tiebreak at ${games - 1}–${games - 1}: enter its points.`,
  tiebreakLost: "The side that won the tiebreak wins the set.",
  tiebreakToPlay: (games: number) => `At ${games - 1}–${games - 1} the set goes to a tiebreak: enter its points.`,
  onePointMissing: "Enter both sides' tiebreak points.",
  tiebreakFinished: (games: number) => `A finished tiebreak wins the set ${games}–${games - 1}.`,
  noTiebreak: (games: number) => `Only a set won ${games}–${games - 1} has tiebreak points.`,
  bothWon: (games: number) => `${games}–${games} can't happen: at ${games - 1}–${games - 1} the set goes to a tiebreak.`,
  unfinishedSet: (games: number) => `A set ends at ${games} games, or ${games}–${games - 1} on a tiebreak.`,
  noSets: "Enter the score of each set.",
  oneSetOnly: "This league plays one set.",
  threeSetsAtMost: "This league plays best of three sets.",
  alreadyWon: "The game was already won: there's no set after that.",
  notARetirement: "These sets finish the game, so it wasn't a retirement.",
  unfinishedGame: "The game isn't finished: enter the rest of the sets, or record a retirement.",
};
