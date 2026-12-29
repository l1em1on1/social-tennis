export const socialListWords = {
  joined: "In",
  off: "it's off, so nobody plays",
  playing: "Playing",
  waiting: "Waiting",
  maybes: "Maybes",
  noPlace: "never given a place",
  nobody: "Nobody's on the list.",
  yet: "Nobody's in yet.",
  left: "Everyone in the draw has left.",
  manual: "a manager fills any place that comes up",
  automatic: "in order: the first moves up when someone leaves",
  guest: "Guest",
  rating: "rating ",
  guide: "The number by a name is their rating in this social, from its scores alone.",
  drawn: ({ filled, empty }: { filled: string; empty: number }) =>
    `in the draw, on ${filled}${empty > 0 ? `, ${empty === 1 ? "a place" : `${empty} places`} empty` : ""}`,
  courts: ({ filled, total }: { filled: string; total: string }) => `${filled}, of ${total}`,
};
