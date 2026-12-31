import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { invitationNotices, socialManagerNotices, socialNotices, type NoticedSocial } from "@/words/social-notices";

/** A change to the invitations names the member from `invitees`. */
export function SocialNotice({
  query,
  social,
  invitees = [],
}: {
  query: Query;
  social: NoticedSocial;
  invitees?: readonly { playerId: string; name: string }[];
}): ReactNode {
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
