const howMany = "How many games did each side win?";

export const socialScoreWords = {
  fullDraw: "Full draw",
  and: " and ",
  /** The button on a game: the short words are for a court's narrow card. */
  change: { short: "Change", full: "Change the score" },
  add: { short: "Score", full: "Put the score in" },
  title: ({ round, court }: { round: number; court: string }) => `Round ${round} · ${court}`,
  buttonLabel: ({ button, round, court }: { button: string; round: number; court: string }) => `${button}, round ${round}, ${court}`,
  howMany,
  howManyRiver: `${howMany} A river game can't end level: settle it on court first.`,
  saving: "Saving the score…",
  save: "Save the score",
  river: "Put each score in as the game ends: the next round comes once every court's in.",
  won: "Won",
  lost: "Lost",
  drew: "Drew",
};

export const addGameWords = {
  title: "Add a game",
  triggerMember: "Add a game you played",
  what: "For a game that isn't in the draw as you played it. It takes the place of what we worked out for that round, unless that has a score.",
  round: "Round",
  court: "Court",
  singles: " · singles",
  pick: "Pick a player…",
  one: "One side",
  other: "The other side",
  first: "First player",
  player: "Player",
  partner: "Partner",
  games: "Games won",
  adding: "Adding the game…",
  submit: "Add the game",
};
