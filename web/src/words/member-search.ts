export const memberSearchWords = {
  name: "Find a member",
  hint: "Part of their name.",
  level: "Level",
  gender: "Plays as",
  any: "Any",
  noLevel: "No level",
  levelFilter: (level: number | "none") => (level === "none" ? "no level" : `level ${level}`),
  clear: "Show everyone",
};
