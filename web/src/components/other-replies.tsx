import type { ReactNode } from "react";
import type { components } from "@/lib/api/schema";
import { otherReplyWords as words } from "@/words/replies";

type Player = components["schemas"]["NamedPlayer"];

function Names({ title, onDay, players }: { title: string; onDay: string; players: Player[] }): ReactNode {
  return (
    players.length > 0 && (
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-accent underline">
          <span>
            {title}
            <span className="sr-only">{onDay}</span>
          </span>
        </summary>
        <ul aria-label={`${title}${onDay}`} className="flex flex-col gap-1 pb-2 text-sm">
          {players.map((player) => (
            <li key={player.id} className="break-words">
              {player.name}
            </li>
          ))}
        </ul>
      </details>
    )
  );
}

/** Who said Out to a week, and who hasn't said: for whoever runs it. Folded, since no reply can be most of the club. */
export function OtherReplies({
  outs,
  noReply,
  onDay = "",
}: {
  outs: Player[];
  noReply: Player[];
  /** Heard after each title, where the page has more than one week. */
  onDay?: string;
}): ReactNode {
  return (
    (outs.length > 0 || noReply.length > 0) && (
      <div>
        <Names title={words.out(outs.length)} onDay={onDay} players={outs} />
        <Names title={words.noReply(noReply.length)} onDay={onDay} players={noReply} />
      </div>
    )
  );
}
