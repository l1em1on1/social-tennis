import { DoneState, ErrorState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/league";
import { THINGS_MOVED } from "@/lib/social";
import { notices, type Query } from "@/lib/writes/core";

type Social = Pick<
  components["schemas"]["GetSocialResponse"],
  "name" | "weekday" | "firstDate" | "endedAt" | "runsClub" | "invitationOnly"
>;

const didntSave = (description: string) => ({ title: "That didn't save", description });

/** The Social itself: created, its settings changed, or ended. */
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

/** Who runs it, from its Managers card. */
export const socialManagerNotices = notices("managers", {
  refused: {
    // Worded for who's reading it: one of its own managers can't make anyone a Social manager, so isn't sent to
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

/** Who's invited, from its Invited card: whom, by their name on the card. */
export const invitationNotices = notices("invitations", {
  refused: {
    pick: () => didntSave("Pick a member to invite, then try again."),
  },
  done: {
    invited: (name: string) => (
      <>
        All set! <strong>{name}</strong> is invited.
      </>
    ),
    uninvited: (name: string, { invitationOnly }: Social) => (
      <>
        Done. <strong>{name}</strong> is off the invitations{invitationOnly ? ", and off the weeks still to come" : ""}.
      </>
    ),
  },
});

/**
 * What the page says above its cards about a write sent back to it: what it did, or why it didn't. A change to the
 * invitations names the member from `invitees`.
 */
export function SocialNotice({
  query,
  social,
  invitees = [],
}: {
  query: Query;
  social: Social;
  invitees?: readonly { playerId: string; name: string }[];
}) {
  const refused = socialManagerNotices.read(query);
  if (refused) return <ErrorState {...refused.words(social)} />;
  const invitations = invitationNotices.read(query);
  if (invitations?.kind === "refused") return <ErrorState {...invitations.words()} />;
  if (invitations) {
    const invitee = invitees.find((each) => each.playerId === query.player);
    return invitee ? <DoneState>{invitations.words(invitee.name, social)}</DoneState> : null;
  }
  const done = socialNotices.read(query);
  // A Social says it has ended only once it has.
  if (!done || (done.code === "ended" && social.endedAt === null)) return null;
  return <DoneState>{done.words(social)}</DoneState>;
}
