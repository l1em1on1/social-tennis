import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { notices, type Query } from "@/lib/writes/core";

/** Adding someone by email: why it didn't work, or who's in now. */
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
    invited: (email: string) => (
      <>
        All set! <strong>{email}</strong> is pre-approved. If they have a player already, they&apos;re in the club now. If not, they&apos;re
        in as soon as they sign in with that address and save their name. We don&apos;t email them, so let them know.
      </>
    ),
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
        Got it! <strong>Court {number}</strong> is saved.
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
        Got it! <strong>Court {number}</strong>&apos;s closure is saved.
      </>
    ),
    removed: (number: number) => (
      <>
        Done! <strong>Court {number}</strong>&apos;s closure is gone.
      </>
    ),
  },
});

/**
 * The notice a Club's page was sent back with. A confirmation names who or what it's about, which travels beside it in
 * the URL: `?name=…&notice=add.added`.
 */
export function ClubNotice({ query }: { query: Query }): ReactNode {
  const add = addNotices.read(query);
  const courts = courtNotices.read(query);
  const closures = closureNotices.read(query);
  if (add?.kind === "refused") return <ErrorState {...add.words} />;
  if (courts?.kind === "refused") return <ErrorState {...courts.words} />;
  if (closures?.kind === "refused") return <ErrorState {...closures.words} />;

  const { name, email, court } = query;
  if (add?.code === "added" && typeof name === "string") return <DoneState>{add.words(name)}</DoneState>;
  if (add?.code === "invited" && typeof email === "string") return <DoneState>{add.words(email)}</DoneState>;
  const number = typeof court === "string" && /^\d{1,2}$/.test(court) ? Number(court) : null;
  if (courts && number !== null) return <DoneState>{courts.words(number)}</DoneState>;
  if (closures && number !== null) return <DoneState>{closures.words(number)}</DoneState>;
  return null;
}
