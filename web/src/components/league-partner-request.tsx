import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { ButtonVariant } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { takeBackLeagueJoinRequest } from "@/lib/actions/leagues";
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
      <SubmitButton variant={variant} pendingLabel="Taking back…" aria-label={label}>
        Take back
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
        <Badge tone="warning">Asked with you</Badge>{" "}
        <span className="text-fg-muted">
          {named.name} asked to join with you as partners on {formatDayOf(named.requestedAt, league.timeZone)}. A manager decides. Not
          playing together? Take it back.
        </span>
      </p>
      <TakeBackRequest
        variant={takeBack}
        league={league}
        askerId={named.playerId}
        label={`Take back ${named.name}'s request to join ${league.name} with you`}
      />
    </div>
  );
}
