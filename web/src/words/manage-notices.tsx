import { addAccountWords } from "@/words/add-account";
import { notices } from "@/lib/writes/core";
export const courtName = (number: number): string => `Court ${number}`;

export const addNotices = notices("add", {
  refused: {
    email: { title: "That email address didn't work", description: "Check it for typos, then try again." },
    player: {
      title: "That player wasn't added",
      description: "Check the email address, and type a name of up to 100 characters, without tabs.",
    },
  },
  done: {
    added: (name: string) => (
      <>
        Done! <strong>{name}</strong> is in the club.
      </>
    ),
    invited: addAccountWords.done,
  },
});

export const courtNotices = notices("courts", {
  refused: {
    invalid: { title: "That court didn't save", description: "Give it a number from 1 to 99, and pick its surface from the list." },
    "court-number-taken": {
      title: "That court didn't save",
      description: "The club has a court with that number already. Give it another.",
    },
  },
  done: {
    saved: (number: number) => (
      <>
        Got it! <strong>{courtName(number)}</strong> is saved.
      </>
    ),
  },
});

export const closureNotices = notices("closures", {
  refused: {
    invalid: { title: "That closure didn't save", description: "Pick its first day, and a last day on or after it, or none." },
  },
  done: {
    saved: (number: number) => (
      <>
        Got it! <strong>{courtName(number)}</strong>&apos;s closure is saved.
      </>
    ),
    removed: (number: number) => (
      <>
        Done! <strong>{courtName(number)}</strong>&apos;s closure is gone.
      </>
    ),
  },
});
