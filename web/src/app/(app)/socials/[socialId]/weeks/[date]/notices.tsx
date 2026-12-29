import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { SocialAnswer } from "@/lib/social";
import { replyNotices } from "@/words/social-reply-notices";
import type { Query } from "@/lib/writes/core";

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
  return <DoneState>{notice.words({ name: player.name, answer: player.answer })}</DoneState>;
}
