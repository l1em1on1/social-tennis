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
  together: "and",
  won: " won",
  allScored: (courts: number) => (courts === 1 ? "The score's in" : `All ${courts} scores are in`),
  show: "Show",
  hide: "Hide",
  scored: "It has a score, so changes to the list leave it as it was played.",
  empty: "Empty place",
  anEmpty: "an empty place",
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

/** What a tap or a swap did, or what to tap next, for the page's status line. */
export function drawTapWords(someScored: boolean): {
  gives: (given: { player: string; holder: string | null }) => string;
  swapped: (swap: { first: string | null; second: string | null; round: number }) => string;
  placePicked: (picked: { name: string | null; round: number; someoneWaiting: boolean }) => string;
  waitingPicked: (name: string) => string;
} {
  // A place given goes to every round still to score once one has a score.
  const every = someScored ? "in every round without a score" : "in every round";
  return {
    gives: ({ player, holder }) => `Done! ${player} takes ${holder ? `${holder}'s place` : "the empty place"}, ${every}.`,
    swapped: ({ first, second, round }) =>
      `Done! ${first ?? "The empty place"} and ${second ?? "the empty place"} swapped, in round ${round}.`,
    placePicked: ({ name, round, someoneWaiting }) =>
      `${name ?? "The empty place"} picked, in round ${round}. Now tap who to swap with in round ${round}${someoneWaiting ? ", or someone not in the draw" : ""}.`,
    waitingPicked: (name) => `${name} picked. Now tap a name in the draw, and ${name} takes that place ${every}.`,
  };
}

export const drawFillWords = { tap: "tap to fill", nobody: "nobody's waiting" };

/** Why a draw made now would differ from the one there is. */
export const outOfDateWords = {
  format: ({ then, now }: { then: string; now: string }) =>
    `It was drawn as ${then.toLowerCase()}, and this week's ${now.toLowerCase()} now.`,
  rounds: ({ then, now }: { then: number; now: number }) => `It has ${socialDrawWords.rounds(then)}, and this week has ${now} now.`,
  courts: ({ then, now }: { then: string; now: string }) => `It's on ${then}, and the list fills ${now} now.`,
  other: "This week's changed since the draw was made.",
  moves: ({ gain, wait }: { gain: string | null; wait: string | null }) =>
    `Made again, ${[gain && `${gain} would get a place`, wait && `${wait} would wait`].filter(Boolean).join(", and ")}.`,
};
