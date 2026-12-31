import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { HiddenFields, type FormFields } from "@/components/ui/hidden-fields";
import { SubmitButton } from "@/components/ui/submit-button";
import { followWords as words } from "@/words/follow";

export interface FollowPlayer {
  playerId: string;
  name: string;
  following: boolean;
}

/** A social or a coaching session, followed for each of a member's players. Named where they've more than one in the club. */
export function FollowPlayers({
  players,
  named,
  hint,
  fields,
  action,
}: {
  players: FollowPlayer[];
  named: boolean;
  hint: string;
  fields: FormFields;
  action: (formData: FormData) => Promise<void>;
}): ReactNode {
  return (
    <div className="flex flex-col gap-3">
      {players.map(({ playerId, name, following }) => (
        <form key={playerId} action={action} className="flex flex-wrap items-center justify-between gap-3">
          <HiddenFields fields={{ ...fields, playerId, following: String(!following) }} />
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            {named && <span className="font-medium break-words">{name}</span>}
            {following && <Badge tone="success">{words.following}</Badge>}
          </span>
          <SubmitButton variant="secondary" pendingLabel={words.pending}>
            {following ? words.unfollow : words.follow}
            {named && <span className="sr-only">{words.forPlayer(name)}</span>}
          </SubmitButton>
        </form>
      ))}
      <p className="text-sm text-fg-muted">{hint}</p>
    </div>
  );
}
