import type { ReactNode } from "react";
import { DoneState, ErrorState } from "@/components/ui/states";
import type { Query } from "@/lib/writes/core";
import { didntSave } from "@/words/writes";
import { arrangementNotices, gameWords, scoreFormClosedNotices, scoreNotices, subNotices } from "@/words/game";

export function GameNotice({ query, stage }: { query: Query; stage: string }): ReactNode {
  const closed = scoreFormClosedNotices.read(query);
  const notice = closed ?? scoreNotices.read(query) ?? arrangementNotices.read(query) ?? subNotices.read(query);
  if (!notice) return null;
  const words = typeof notice.words === "function" ? notice.words(stage) : notice.words;
  if (closed) return <ErrorState title={gameWords.cantScore} description={words} />;
  return notice.kind === "refused" ? <ErrorState {...didntSave(words)} /> : <DoneState tone="success">{words}</DoneState>;
}
