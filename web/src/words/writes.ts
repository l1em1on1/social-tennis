import type { RefusedWords } from "../lib/writes/core";

export const didntSave = (description: string): RefusedWords => ({ title: "That didn't save", description });

export const THINGS_MOVED = "Things moved while you were looking. Have a look and try again.";

/** A conflict nothing has words of its own for. */
export const conflictWords: RefusedWords = { title: "That didn't go through", description: THINGS_MOVED };

/** The form sent something it doesn't offer: a page left open over a release, or a form changed by hand. */
export const NOT_OFFERED = {
  choices: "Some of the choices weren't ones this form offers. Reload and try again.",
  values: "Some of the values weren't ones this form offers. Reload and try again.",
};
