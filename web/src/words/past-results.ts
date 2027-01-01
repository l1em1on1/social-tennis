export const pastWords = {
  replaceClub: "Saving replaces the club file. Players still needed by another file stay. Tonight's ratings count these instead.",
  club: "Club ratings only",
  destination: (name?: string) => `Results for ${name ?? "the club (ratings only)"}`,
  explain: (name: string) =>
    `Games count towards stats for ${name}, club stats and club ratings, and doubles towards its own ratings too. Use the dates you played. Leave out games already saved elsewhere.`,
  save: ({ name, replaces }: { name: string; replaces: boolean }) =>
    replaces
      ? `Saving replaces only the file for ${name}. Other files stay as they are.`
      : `Saving adds these games to ${name}. Other files stay as they are.`,
  remove: (name: string) => `Remove past results for ${name}?`,
  empty: (name: string) => `No past results for ${name} yet.`,
};
