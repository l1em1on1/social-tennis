const roundPrefix = "Round ";

export const socialDrawWords = {
  night: (name: string) => `${name}'s night`,
  notPlaying: "Not playing",
  board: "The board",
  caption: "The board: everyone's court, round by round",
  name: "Name",
  yours: " (yours)",
  singlesMark: "S",
  singlesLabel: ", singles",
  boardKey: ({ singles, missing }: { singles: boolean; missing: boolean }) =>
    `Numbers are courts.${singles ? " S is a singles court." : ""}${missing ? " ? has no court now." : ""}`,
  title: "The draw",
  making: "Making the draw…",
  remakeTitle: "Make the draw again?",
  remake: "Make the draw again",
  removeTitle: "Take the draw away?",
  remove: "Take the draw away",
  removing: "Taking it away…",
  tooFew: "There aren't enough in for a court yet, so there's nothing to draw.",
  ready: "Make it when the list's ready: it draws who's playing, from the top. You can make it again until the week starts.",
  refresh: "Make it again to bring it up to date.",
  underway: "It's under way, so it stays as it is: swap names to change it.",
  make: "Make the draw",
  stale: "Out of date",
  off: "It's off, so its draw stays as it is, and comes back with the week.",
  staleTitle: "The draw's out of date",
  restart: "It starts over from the list as it is now, in its order. Any names you swapped in the draw go back.",
  confirmRemake: "Make it again",
  confirmRemove: "Take it away",
  removed: "Its rounds go, and everyone's places in them. The list stays as it is, and you can make the draw again until the week starts.",
  waiting: "Not in the draw",
  order: "in list order",
  against: "against",
  versus: "v",
  together: "and",
  won: " won",
  scored: "It has a score, so changes to the list leave it as it was played.",
  empty: "Empty place",
  guest: "Guest",
  singles: "singles",
  roundPrefix,
  round: (n: number) => `${roundPrefix}${n}`,
  rounds: (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`,
  progress: ({ latest, total }: { latest: number; total: number }) => `round ${latest} of ${total}`,
  swap: (scored: boolean) =>
    `Tap two names in a round to swap them, for that round only. Tap a name and someone not in the draw to give them that place, in every round${scored ? " without a score" : ""}.`,
  waitingName: (name: string) => `${name}, not in the draw`,
  place: ({ name, round, court }: { name: string; round: number; court: string }) => `${name}, round ${round}, ${court}`,
  courts: (n: number) => `Round ${n}'s courts`,
  partner: (name: string) => `with ${name}`,
  earlier: (name: string) => `${name}'s earlier rounds`,
  later: (name: string) => `${name}'s later rounds`,
  emptyHint: (hint: string) => `Empty place: ${hint}`,
  guestName: (name: string) => `${name} Guest`,
};

/** Nobody waiting takes one by themselves: a manager fills it. */
export function emptyPlaces({
  empty,
  reader,
  someoneWaiting,
}: {
  empty: number;
  reader: "member" | "manager" | "over";
  someoneWaiting: boolean;
}): string {
  const which = `${empty === 1 ? "A place is" : `${empty} places are`} empty in every round`;
  const it = empty === 1 ? "it" : "them";
  if (reader === "over") return `${which}.`;
  if (reader === "member") return `${which}. Whoever runs this social fills ${it}.`;
  return someoneWaiting
    ? `${which}. To fill ${empty === 1 ? "it, tap it" : "one, tap it"}, then someone not in the draw.`
    : `${which}: nobody's waiting to take ${it}. Once someone's in, you can give ${empty === 1 ? "it to them" : "them one"}.`;
}
