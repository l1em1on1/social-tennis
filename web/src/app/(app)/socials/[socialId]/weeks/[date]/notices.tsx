import { ErrorState } from "@/components/ui/states";
import type { SocialAnswer } from "@/lib/social";
import { notices, type Query } from "@/lib/writes/core";

/** What a reply just said, by its answer (#15): where the Player now stands is on their card below. */
const REPLIED: Record<SocialAnswer, string> = { In: "is in", Maybe: "is a maybe", Out: "is out" };

/** Why a reply didn't save. With two Players on the page, the title names whose reply it was. */
const didntSave = (description: string) => (name?: string) => ({
  title: name ? `${name}'s reply didn't save` : "That reply didn't save",
  description,
});

/**
 * What a week's page for members says about a reply sent back to it (#288, ADR-0042), with the Player whose it was
 * beside the notice: `?player=…&notice=reply.saved`. Why it didn't save is by the API's type: the week's state as a
 * member sees it, since only its managers open a week early or bring one back; and the limits, as the API's titles say
 * them (#330), which refuse only a member's own reply, since a manager's add skips them. `replyToSocialWeek` lands
 * here, and the page reads it. A score's notices are in `components/social-score-notices.tsx`.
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

/** What the page says above its cards about a reply: what it said, or why it didn't save, for one of `players`. */
export function ReplyNotice({
  query,
  players,
}: {
  query: Query;
  /** The member's own Players on the page. */
  players: readonly { playerId: string; name: string; answer?: SocialAnswer | null }[];
}) {
  const notice = replyNotices.read(query);
  if (!notice) return null;
  const player = players.find((each) => each.playerId === query.player);
  if (notice.kind === "refused") return <ErrorState {...notice.words(player?.name)} />;
  if (!player?.answer) return null;
  return (
    <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
      {notice.words(player.name, player.answer)}
    </p>
  );
}
