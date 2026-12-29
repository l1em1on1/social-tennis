import { addAccountWords } from "@/words/add-account";
import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import { notices, type Query } from "@/lib/writes/core";

export const admissionNotices = notices("admission", {
  done: { admitted: addAccountWords.done },
  refused: { invalid: addAccountWords.failed },
});

export const clubNotices = notices("clubs", {
  done: { ratings: "All set! Player and Social ratings recalculated." },
  refused: {
    gone: { title: "Ratings weren't recalculated", description: "We couldn't find that club. Check the list and try again." },
    name: { title: "That club name didn't work", description: "Type a name of up to 200 characters, then try again." },
  },
});

/** A User's roles sheet: the Admin role stays with the only Admin, or one in the app's configuration. */
export const roleNotices = notices("roles", {
  refused: {
    // Whichever of the API's codes it was: `admin-by-setting` or `last-admin`.
    "admin-kept": {
      title: "The Admin role wasn't removed",
      description: "That person is the only Admin, or is an Admin in the app's configuration.",
    },
  },
});

/** The page offers none of these Users for removal, so a refusal means the list changed underneath it: one set of words. */
const userKept = {
  title: "That user wasn't removed",
  description: "They're you, the only Admin, or an Admin in the app's configuration.",
};

export const removalNotices = notices("removal", {
  refused: { "own-account": userKept, "admin-by-setting": userKept, "last-admin": userKept, "user-kept": userKept },
});

export function AdminNotice({ query }: { query: Query }): ReactNode {
  for (const notice of [admissionNotices.read(query), clubNotices.read(query), roleNotices.read(query), removalNotices.read(query)]) {
    if (notice) return notice.kind === "done" ? <DoneState tone="success">{notice.words}</DoneState> : <ErrorState {...notice.words} />;
  }
  return null;
}
