// PROTOTYPE — throwaway (branch prototype/social-draw-courts). Never merge into main.
// The design proposals' keys and names, in a plain module: the page (a server component) reads them, and a
// `"use client"` module's exports reach the server only as client references.
export const DRAW_VARIANTS = [
  { key: "now", name: "As it is" },
  { key: "A", name: "Court diagrams" },
  { key: "B", name: "Your night + the board" },
  { key: "C", name: "Courts, round by round" },
  { key: "D", name: "Order of play" },
];
