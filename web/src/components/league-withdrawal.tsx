import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { askToWithdraw, cancelWithdrawal } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import { formatDayOf } from "@/lib/dates";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/** Whether the Player's Team has left the League: the card then says so in place of their ladder. */
export function hasWithdrawn(league: PlayerLeague): boolean {
  return league.withdrawal?.status === "Accepted";
}

/**
 * Where leaving a League stands, on the Player's card on Leagues: that their Team has withdrawn, that a partner leaves
 * at the close, a request waiting on a Manager, or a Manager's "no". Otherwise nothing.
 */
export function WithdrawalState({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const { withdrawal, stage, place, partnerName, ended } = league;
  const who = partnerName ? `You and ${partnerName}` : "You";
  /** The day of an instant in the Club's time zone; empty for none. */
  const day = (instant: string | null | undefined): string => (instant ? formatDayOf(instant, league.timeZone) : "");

  if (withdrawal?.status === "Accepted") {
    return (
      <p className="text-sm">
        <Badge>Withdrawn</Badge>{" "}
        <span className="text-fg-muted">
          {who} left this league on {day(withdrawal.decidedAt)}.{" "}
          {stage && place && !ended
            ? `Your place stays on the ladder until Stage ${stage.number} closes, but games without a score won't be played: a manager marks them not played. Results you've played stay.`
            : "Results you've played stay."}
        </span>
      </p>
    );
  }
  if (!stage || !place || ended) return null;

  // A doubles partner leaving at the close: the manager set it, so only they can take it back.
  if (withdrawal?.status === "PartnerLeaving") {
    const you = withdrawal.playerId === playerId;
    return (
      <p className="text-sm">
        <Badge tone="warning">Leaving at the close</Badge>{" "}
        <span className="text-fg-muted">
          {you
            ? `You leave this league when Stage ${stage.number} closes. Until then, ${partnerName ? `you and ${partnerName}` : "you"} play on, with subs when you need them. If plans change, ask a manager.`
            : `${partnerName ?? "Your partner"} leaves this league when Stage ${stage.number} closes, and a manager names your new partner by then. Until then, you play on, with subs when you need them.`}
        </span>
      </p>
    );
  }

  if (withdrawal?.status === "Pending") {
    return (
      <p className="text-sm">
        <Badge tone="warning">Asked to leave</Badge>{" "}
        <span className="text-fg-muted">
          {/* The Team's request: either partner may have asked. */}
          {partnerName ? `You or ${partnerName}` : "You"} asked on {day(withdrawal.requestedAt)}. A manager decides.
        </span>
      </p>
    );
  }
  if (withdrawal?.status === "Declined") {
    return (
      <p className="text-sm">
        <Badge tone="danger">Not accepted</Badge>{" "}
        <span className="text-fg-muted">
          A manager kept you in on {day(withdrawal.decidedAt)}. If you think that&apos;s a mistake, ask them.
        </span>
      </p>
    );
  }
  return null;
}

/**
 * The way out of a running League, last and quiet on the Player's card, for a Team on an open Stage's ladder: Ask to
 * leave, behind a sheet, or Take back while a Manager decides. Before the start, or off the ladder, a Player leaves by
 * asking a Manager to take them out; a partner's leaving at the close is the Manager's to undo; and once they've
 * withdrawn or the League has ended, there's nothing left to leave.
 */
export function LeaveLeague({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const { withdrawal, stage, place, partnerName, ended } = league;
  if (!stage || !place || ended || withdrawal?.status === "Accepted" || withdrawal?.status === "PartnerLeaving") return null;
  if (withdrawal?.status === "Pending") {
    return (
      <form action={cancelWithdrawal}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton variant="ghost" pendingLabel="Taking back…" aria-label={`Take back the request to leave ${league.name}`}>
          Take back
        </SubmitButton>
      </form>
    );
  }
  return (
    <Sheet title={`Leave ${league.name}?`} trigger="Ask to leave" triggerVariant="ghost">
      <p className="text-fg-muted">
        A manager decides. If they say yes, {partnerName ? `you and ${partnerName} keep your` : "you keep your"} place on the ladder until
        Stage {stage.number} closes, then leave it. Games without a score by then won&apos;t be played: a manager marks them not played.
        Results you&apos;ve played stay.
      </p>
      {league.type === "Foursomes" && (
        <p className="text-fg-muted">At the close, the manager names a player to take your place, so the Division stays 4.</p>
      )}
      <form action={askToWithdraw}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton fullWidth pendingLabel="Asking…" aria-label={`Ask to leave ${league.name}`}>
          Ask to leave
        </SubmitButton>
      </form>
    </Sheet>
  );
}
