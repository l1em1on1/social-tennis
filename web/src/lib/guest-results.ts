import { membersHref } from "@/lib/club";
import { notices } from "@/lib/writes/core";
import { guestWords as words } from "@/words/guest-results";

export const historyHref = (clubId: string, playerId: string): string => `${membersHref(clubId)}/${playerId}/guest-results`;

export const guestNotices = notices("guest-credit", {
  done: { linked: words.saved, removed: words.removed },
  refused: { "list-changed": words.refused },
});
