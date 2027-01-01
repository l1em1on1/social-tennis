import { leagueWords as words } from "@/words/leagues";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { ButtonVariant } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { takeBackLeagueJoinRequest } from "@/lib/actions/league-entry";
import type { components } from "@/lib/api/schema";
import { formatDayOf } from "@/lib/dates";

type PlayerLeague = components["schemas"]["PlayerLeague"];

export function TakeBackRequest({
  league,
  askerId,
  label,
  variant = "secondary",
}: {
  league: PlayerLeague;
  askerId: string;
  label: string;
  variant?: ButtonVariant;
}): ReactNode {
  return (
    <form action={takeBackLeagueJoinRequest}>
      <input type="hidden" name="leagueId" value={league.id} />
      <input type="hidden" name="playerId" value={askerId} />
      <SubmitButton variant={variant} pendingLabel={words.takingBack} aria-label={label}>
        {words.takeBack}
      </SubmitButton>
    </form>
  );
}

/**
 * Shown wherever the Player's card is: they may already be in the League
 * without a partner, or have been turned down themselves.
 */
export function NamedAsPartner({ league, takeBack }: { league: PlayerLeague; takeBack?: ButtonVariant }): ReactNode {
  const named = league.partnerRequest;
  if (!named) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">
        <Badge tone="warning">{words.named}</Badge>{" "}
        <span className="text-fg-muted">
          {words.namedRequest({ name: named.name, date: formatDayOf(named.requestedAt, league.timeZone) })}
        </span>
      </p>
      <TakeBackRequest
        variant={takeBack}
        league={league}
        askerId={named.playerId}
        label={words.cancelPartner({ name: named.name, league: league.name })}
      />
    </div>
  );
}
