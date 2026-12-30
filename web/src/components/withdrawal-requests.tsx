import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { Decline, RequestRow } from "@/components/ui/request-row";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { decideWithdrawal } from "@/lib/actions/leagues";
import { formatDayOf } from "@/lib/dates";

interface WithdrawalRequestRow {
  id: string;
  teamId: string;
  /** Who asked: a doubles Team can keep its place with a new partner instead. */
  playerId: string | null;
  playerName: string;
  /** As the ladder names it. */
  teamName: string;
  requestedAt: string;
}

/**
 * Said the same way when they approve a request and when they withdraw a Team
 * themselves.
 */
export function WithdrawalConsequences({
  teamName,
  stageNumber,
  foursomes,
}: {
  teamName: string;
  stageNumber: number;
  foursomes: boolean;
}): ReactNode {
  return (
    <>
      <p className="text-fg-muted">{leagueManagerWords.holdsPlace({ team: teamName, stage: stageNumber })}</p>
      <p className="text-fg-muted">{foursomes ? leagueManagerWords.foursomesClose : leagueManagerWords.ladderClose}</p>
    </>
  );
}

export function WithdrawalRequests({
  leagueId,
  stageNumber,
  foursomes,
  timeZone,
  requests,
  keepTeam,
}: {
  leagueId: string;
  stageNumber: number;
  foursomes: boolean;
  /** The Club's, which says the day each asked. */
  timeZone: string;
  requests: WithdrawalRequestRow[];
  /** In doubles, the Team kept with a new partner in place of the one asking. */
  keepTeam?: (request: WithdrawalRequestRow) => ReactNode;
}): ReactNode {
  if (requests.length === 0) return null;
  return (
    <Card title={leagueManagerWords.asking} aside={<Badge tone="warning">{leagueManagerWords.waiting(requests.length)}</Badge>}>
      <ul aria-label={leagueManagerWords.leaveRequests} className="divide-y divide-border">
        {requests.map((request) => (
          <RequestRow
            key={request.id}
            title={request.playerName}
            answers={
              <>
                <Sheet
                  title={leagueManagerWords.confirmLeaving(request.teamName)}
                  trigger={
                    <>
                      {leagueManagerWords.agree}
                      <span className="sr-only">
                        {" "}
                        {request.teamName}
                        {leagueManagerWords.leavingSuffix}
                      </span>
                    </>
                  }
                  triggerVariant="secondary"
                >
                  <WithdrawalConsequences teamName={request.teamName} stageNumber={stageNumber} foursomes={foursomes} />
                  <form action={decideWithdrawal}>
                    <HiddenFields fields={{ leagueId, requestId: request.id, accept: "true" }} />
                    <SubmitButton
                      fullWidth
                      pendingLabel={leagueManagerWords.approving}
                      aria-label={leagueManagerWords.approveLeaving(request.teamName)}
                    >
                      {leagueManagerWords.approveLabel(request.teamName)}
                    </SubmitButton>
                  </form>
                </Sheet>
                {keepTeam?.(request)}
                <Decline
                  action={decideWithdrawal}
                  fields={{ leagueId, requestId: request.id, accept: "false" }}
                  label={leagueManagerWords.declineLeaving(request.playerName)}
                />
              </>
            }
          >
            {request.teamName !== request.playerName && <>{leagueManagerWords.forPlayer(request.teamName)} </>}
            {leagueManagerWords.askedOn(formatDayOf(request.requestedAt, timeZone))}
          </RequestRow>
        ))}
      </ul>
    </Card>
  );
}
