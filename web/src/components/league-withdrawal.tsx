import { withdrawalWords as words } from "@/words/league-withdrawal";
import { leagueWords } from "@/words/leagues";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { askToWithdraw, cancelWithdrawal } from "@/lib/actions/league-withdrawals";
import type { components } from "@/lib/api/schema";
import { formatDayOf } from "@/lib/dates";

type PlayerLeague = components["schemas"]["PlayerLeague"];

export function hasWithdrawn(league: PlayerLeague): boolean {
  return league.withdrawal?.status === "Accepted";
}

export function WithdrawalState({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const { withdrawal, stage, place, partnerName, ended } = league;
  const day = (instant: string | null | undefined): string => (instant ? formatDayOf(instant, league.timeZone) : "");

  if (withdrawal?.status === "Accepted") {
    return (
      <p className="text-sm">
        <Badge>{words.withdrawn}</Badge>{" "}
        <span className="text-fg-muted">
          {words.left({ partnerName, date: day(withdrawal.decidedAt) })}{" "}
          {stage && place && !ended ? words.until(stage.number) : words.results}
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
        <Badge tone="warning">{words.leaving}</Badge>{" "}
        <span className="text-fg-muted">
          {you ? words.youLeave({ partnerName, stage: stage.number }) : words.partnerLeaves({ partnerName, stage: stage.number })}
        </span>
      </p>
    );
  }

  if (withdrawal?.status === "Pending") {
    return (
      <p className="text-sm">
        <Badge tone="warning">{words.pending}</Badge>{" "}
        <span className="text-fg-muted">
          {/* The Team's request: either partner may have asked. */}
          {words.requested({ partnerName, date: day(withdrawal.requestedAt) })}
        </span>
      </p>
    );
  }
  if (withdrawal?.status === "Declined") {
    return (
      <p className="text-sm">
        <Badge tone="danger">{leagueWords.rejected}</Badge> <span className="text-fg-muted">{words.kept(day(withdrawal.decidedAt))}</span>
      </p>
    );
  }
  return null;
}

/**
 * Before the start, or off the ladder, a Player leaves by asking a Manager to
 * take them out. A partner's leaving at the close is the Manager's to undo.
 */
export function LeaveLeague({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const { withdrawal, stage, place, partnerName, ended } = league;
  if (!stage || !place || ended || withdrawal?.status === "Accepted" || withdrawal?.status === "PartnerLeaving") return null;
  if (withdrawal?.status === "Pending") {
    return (
      <form action={cancelWithdrawal}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton variant="ghost" pendingLabel={leagueWords.takingBack} aria-label={words.cancel(league.name)}>
          {leagueWords.takeBack}
        </SubmitButton>
      </form>
    );
  }
  return (
    <Sheet title={words.title(league.name)} trigger={words.ask} triggerVariant="ghost">
      <p className="text-fg-muted">{words.confirm({ partnerName, stage: stage.number })}</p>
      {league.type === "Foursomes" && <p className="text-fg-muted">{words.replacement}</p>}
      <form action={askToWithdraw}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton fullWidth pendingLabel={leagueWords.asking} aria-label={words.askLabel(league.name)}>
          {words.ask}
        </SubmitButton>
      </form>
    </Sheet>
  );
}
