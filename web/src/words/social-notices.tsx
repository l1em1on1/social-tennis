import type { components } from "@/lib/api/schema";
import { formatDate } from "@/lib/dates";
import { notices } from "@/lib/writes/core";
import { didntSave, THINGS_MOVED } from "@/words/writes";

export type NoticedSocial = Pick<
  components["schemas"]["GetSocialResponse"],
  "name" | "weekday" | "firstDate" | "endedAt" | "runsClub" | "invitationOnly"
>;

export const socialNotices = notices("social", {
  done: {
    created: ({ name, weekday, firstDate }: NoticedSocial) => (
      <>
        All set! <strong>{name}</strong> runs every {weekday}. Its first week, {formatDate(firstDate)}, is open for replies now.
      </>
    ),
    saved: () => "Got it! The weeks still to come follow the new settings, except what a week changed for itself.",
    ended: ({ name }: NoticedSocial) => (
      <>
        Done! <strong>{name}</strong> has ended. Its past weeks stay below.
      </>
    ),
  },
});

export const socialManagerNotices = notices("managers", {
  refused: {
    // Worded for who's reading it: one of its own managers can't make anyone a Social manager, so isn't sent to
    // Manage to do it.
    "not-a-social-manager": ({ runsClub }: Pick<NoticedSocial, "runsClub">) =>
      didntSave(
        runsClub
          ? "They aren't a social manager here any more. Make them one again on Manage, then give them the social."
          : "They aren't a social manager here any more. Only a manager of the club can make them one again.",
      ),
    "self-removal": () => didntSave("You can't take yourself off a social you run. A manager of the club can."),
    changed: () => didntSave(THINGS_MOVED),
  },
});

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
    uninvited: (name: string, { invitationOnly }: NoticedSocial) => (
      <>
        Done! <strong>{name}</strong> is off the invitations{invitationOnly ? ", and off the weeks still to come" : ""}.
      </>
    ),
  },
});
