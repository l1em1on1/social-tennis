import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import {
  callNotices,
  drawChangeNotices,
  drawNotices,
  drawRemovalNotices,
  listNotices,
  socialWeekNotices,
} from "@/words/social-week-notices";

/**
 * What the page says above its cards about a write sent back to it: what it did, or why it didn't. Whom the list says
 * it about travels beside the notice: a member by the Player id the list has them by (`ins`), since their name isn't
 * on the form, and anyone else by name.
 */
export function WeekNotice({ query, ins }: { query: Query; ins: readonly { playerId: string | null; name: string }[] }): ReactNode {
  const notice =
    socialWeekNotices.read(query) ??
    callNotices.read(query) ??
    listNotices.read(query) ??
    drawNotices.read(query) ??
    drawRemovalNotices.read(query) ??
    drawChangeNotices.read(query);
  if (!notice) return null;
  if (notice.kind === "refused") return <ErrorState {...notice.words} />;
  let said;
  if (typeof notice.words === "string") {
    said = notice.words;
  } else {
    const name = notice.code === "added" ? ins.find((entry) => entry.playerId === query.player)?.name : query.name;
    if (typeof name !== "string") return null;
    said = notice.words(name);
  }
  return <DoneState>{said}</DoneState>;
}
