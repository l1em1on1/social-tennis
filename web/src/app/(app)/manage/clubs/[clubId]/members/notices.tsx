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

/** The notice the Members page was sent back with. A confirmation names the member, whose name travels beside it. */
export function MembersNotice({ query }: { query: Query }) {
  const notice = levelNotices.read(query);
  if (notice?.kind === "refused") return <ErrorState {...notice.words} />;
  return notice && typeof query.name === "string" ? <DoneState>{notice.words(query.name)}</DoneState> : null;
}
