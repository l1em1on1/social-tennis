/** The words on the controls every page shares (`components/ui/`). */

export const pagerWords = {
  /** "users" gives "Pages of users". */
  label: (what: string) => `Pages of ${what}`,
  previous: "Previous",
  next: "Next",
  range: ({ first, last, total }: { first: number; last: number; total: number }) => `${first}–${last} of ${total}`,
};

export const requestWords = { approve: "Approve", approving: "Approving…", decline: "Decline", declining: "Declining…" };

export const stepperWords = { less: "One less", more: "One more" };

export const copyWords = { copy: "Copy link", copied: "Copied", refused: "Selected: copy it from the box" };

export const comboboxWords = {
  list: "Suggestions",
  noMatches: "No one by that name.",
  pick: "Pick a name from the list, or clear the box.",
};

export const pickWords = { cancel: "Cancel", nothing: "Nothing picked." };

export const removeWord = "Remove";

export const searchWord = "Search";

export const closeWord = "Close";

export const versusWord = "v";

export const divisionMarkWords = { prefix: "Division ", title: (division: number) => `Division ${division}` };
