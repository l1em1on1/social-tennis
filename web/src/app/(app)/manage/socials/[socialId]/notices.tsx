import { ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/league";
import { THINGS_MOVED } from "@/lib/social";
import { notices, type Query } from "@/lib/writes/core";

/**
 * What a Social's page for its managers says about a write sent back to it (#288, ADR-0042). `lib/actions.ts` lands its
 * writes here, and the page reads them, so a code can't be sent that has no words.
 */
type Social = Pick<components["schemas"]["GetSocialResponse"], "name" | "weekday" | "firstDate" | "endedAt" | "runsClub">;

const didntSave = (description: string) => ({ title: "That didn't save", description });

/** The Social itself (#15): created, its settings changed, or ended. */
export const socialNotices = notices("social", {
  done: {
    created: ({ name, weekday, firstDate }: Social) => (
      <>
        All set! <strong>{name}</strong> runs every {weekday}. Its first week, {formatDate(firstDate)}, is open for replies now.
      </>
    ),
    saved: () => "Got it! The weeks still to come follow the new settings, except what a week changed for itself.",
    ended: ({ name }: Social) => (
      <>
        Done! <strong>{name}</strong> has ended. Its past weeks stay below.
      </>
    ),
  },
});

/** Who runs it (#15, #341), from its Managers card. */
export const socialManagerNotices = notices("managers", {
  refused: {
    // Worded for who's reading it (#341): one of its own managers can't make anyone a Social manager, so isn't sent to
    // Manage to do it.
    "not-a-social-manager": ({ runsClub }: Social) =>
      didntSave(
        runsClub
          ? "They aren't a social manager here any more. Make them one again on Manage, then give them the social."
          : "They aren't a social manager here any more. Only a manager of the club can make them one again.",
      ),
    "self-removal": () => didntSave("You can't take yourself off a social you run. A manager of the club can."),
    changed: () => didntSave(THINGS_MOVED),
  },
});

/** What the page says above its cards about a write sent back to it: what it did, or why it didn't. */
export function SocialNotice({ query, social }: { query: Query; social: Social }) {
  const refused = socialManagerNotices.read(query);
  if (refused) return <ErrorState {...refused.words(social)} />;
  const done = socialNotices.read(query);
  // A Social says it has ended only once it has.
  if (!done || (done.code === "ended" && social.endedAt === null)) return null;
  return (
    <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
      {done.words(social)}
    </p>
  );
}
