import { ErrorState } from "@/components/ui/states";
import { notices, type Query } from "@/lib/writes/core";

/**
 * Why a write on the Admin page didn't go through (#288, ADR-0042), by the place on the page it's about. `lib/actions.ts`
 * lands its writes here, and the page reads them, so a code can't be sent that has no words.
 */

/** A Club's name, from the Clubs card (#18): creating one, or renaming one. */
export const clubNotices = notices("clubs", {
  refused: {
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

/** Removing a User (#116): the API's three refusals, and any other 409. */
export const removalNotices = notices("removal", {
  refused: { "own-account": userKept, "admin-by-setting": userKept, "last-admin": userKept, "user-kept": userKept },
});

/** Why a write the Admin page was sent back with didn't go through, above its Clubs. */
export function AdminRefusal({ query }: { query: Query }) {
  for (const notice of [clubNotices.read(query), roleNotices.read(query), removalNotices.read(query)]) {
    if (notice) return <ErrorState {...notice.words} />;
  }
  return null;
}
