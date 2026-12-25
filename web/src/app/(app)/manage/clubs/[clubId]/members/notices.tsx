import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { notices, type Query } from "@/lib/writes/core";

/** A member's level, from their sheet. */
export const levelNotices = notices("level", {
  refused: {
    invalid: {
      title: "That didn't save",
      description: "Pick a level from the list.",
    },
    // They left the club while the sheet was open.
    gone: {
      title: "That didn't save",
      description: "They're not in the club any more, so there's no level to give them.",
    },
  },
  done: {
    saved: (name: string) => (
      <>
        Got it! <strong>{name}</strong>&apos;s level is saved.
      </>
    ),
  },
});

/** Giving a player from the club's past results to the person, by email. */
export const claimNotices = notices("claim", {
  refused: {
    email: { title: "That email address didn't work", description: "Check it for typos, then try again." },
    "name-already-held": {
      title: "That player wasn't given",
      description: "That address already has a player with this name. Check it's the right person, or ask an Admin.",
    },
    // Removed with the club's past results, or given to someone by another manager, while the page was open.
    gone: { title: "That player wasn't given", description: "They're not waiting to be given any more. Have a look at the list again." },
  },
  done: {
    claimed: (name: string) => (
      <>
        Done! <strong>{name}</strong> is in the club, with their level and past results. They&apos;re theirs as soon as they sign in with
        that address. We don&apos;t email them, so let them know.
      </>
    ),
  },
});

/** The notice the Members page was sent back with. A confirmation names the member, whose name travels beside it. */
export function MembersNotice({ query }: { query: Query }): ReactNode {
  const notice = levelNotices.read(query) ?? claimNotices.read(query);
  if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
  return notice && typeof query.name === "string" ? <DoneState>{notice.words(query.name)}</DoneState> : null;
}
