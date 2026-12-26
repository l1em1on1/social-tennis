import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { SocialAnswer } from "@/lib/social";
import { notices, type Query, type RefusedWords } from "@/lib/writes/core";

const REPLIED: Record<SocialAnswer, string> = { In: "is in", Maybe: "is a maybe", Out: "is out" };

/** With two Players on the page, the title names whose reply it was. */
const didntSave =
  (description: string): ((name?: string) => RefusedWords) =>
  (name) => ({
    title: name ? `${name}'s reply didn't save` : "That reply didn't save",
    description,
  });

/**
 * By the API's type. The limits refuse only a member's own reply, since a
 * manager's add skips them. A score's notices are in
 * `components/social-score-notices.tsx`.
 */
export const replyNotices = notices("reply", {
  refused: {
    "session-not-open": didntSave("This week isn't open for replies yet. It opens when the week before it ends."),
    "session-off": didntSave("This week's social is off, so replies are closed."),
    "session-started": didntSave("This week has started, so replies are closed now."),
    "social-ended": didntSave("This social has ended, so replies are closed."),
    "outside-levels": didntSave("This social is for other levels."),
    "no-level": didntSave("This social is for set levels, and this player hasn't got one yet. A club manager sets levels."),
    "other-gender": didntSave("This social isn't for this player's gender."),
    "not-invited": didntSave("This social is private, and this player isn't invited."),
    changed: didntSave("Things moved while you were replying. Have a look and try again."),
  },
  done: {
    saved: (name: string, answer: SocialAnswer) => (
      <>
        Got it! <strong>{name}</strong> {REPLIED[answer]}.
      </>
    ),
  },
});

export function ReplyNotice({
  query,
  players,
}: {
  query: Query;
  players: readonly { playerId: string; name: string; answer?: SocialAnswer | null }[];
}): ReactNode {
  const notice = replyNotices.read(query);
  if (!notice) return null;
  const player = players.find((each) => each.playerId === query.player);
  if (notice.kind === "refused") return <ErrorState {...notice.words(player?.name)} />;
  if (!player?.answer) return null;
  return <DoneState>{notice.words(player.name, player.answer)}</DoneState>;
}
