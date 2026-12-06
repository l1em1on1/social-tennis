import { ErrorState } from "@/components/ui/states";
import { notices, type Query } from "@/lib/writes/core";

/**
 * What Manage says about a write sent back to it (#288, ADR-0042), by the place on the page it's about. `lib/actions.ts`
 * lands its writes here, and the page reads them, so a code can't be sent that has no words. A confirmation names who
 * or what it's about, which travels beside the notice: `?name=…&notice=add.added`.
 */

/** Adding someone by email (#224): why it didn't work, or who's in now. */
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

/** A member's level and rating, from their sheet (#15). */
export const levelNotices = notices("level-and-rating", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "Pick a level from the list, and give a rating that's a whole number from 1 to 10,000.",
    },
    // They left the club while the sheet was open.
    gone: {
      title: "That didn't save",
      description: "They're not in the club any more, so there's no level or rating to give them.",
    },
  },
  done: {
    saved: (name: string) => (
      <>
        Got it! <strong>{name}</strong>&apos;s level and rating are saved.
      </>
    ),
  },
});

/** A court's form (#352). */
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

/** The notice Manage was sent back with, above its Clubs: why a write didn't go through, or what it did. */
export function ManageNotice({ query }: { query: Query }) {
  const add = addNotices.read(query);
  const level = levelNotices.read(query);
  const courts = courtNotices.read(query);
  for (const notice of [add, level, courts]) {
    if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
  }

  const { name, email, court } = query;
  const said =
    add?.code === "added" && typeof name === "string"
      ? add.words(name)
      : add?.code === "invited" && typeof email === "string"
        ? add.words(email)
        : level?.code === "saved" && typeof name === "string"
          ? level.words(name)
          : courts?.code === "saved" && typeof court === "string" && /^\d{1,2}$/.test(court)
            ? courts.words(Number(court))
            : null;
  return (
    said && (
      <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
        {said}
      </p>
    )
  );
}
