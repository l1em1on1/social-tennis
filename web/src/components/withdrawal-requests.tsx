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
  /** Their Team as the ladder names it: in doubles, both Players. */
  teamName: string;
  requestedAt: string;
}

/**
 * What withdrawing does, as the Manager confirms it: said the same way when they approve a request and when they
 * withdraw a Team themselves.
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
      <p className="text-fg-muted">
        {teamName} keeps its place until Stage {stageNumber} closes, so the Division keeps its shape. Its games without a score go to your
        to-do, to mark not played. Results already played stay.
      </p>
      <p className="text-fg-muted">
        {foursomes
          ? "When you close the Stage, you name a player to take the place, so the Division stays 4."
          : "When you close the Stage, it leaves the ladder, or you name a player waiting for a place to take it."}
      </p>
    </>
  );
}

/**
 * Requests to leave the League, on its Manager page: who asked, for which Team, and when, with Approve behind a sheet
 * that says what follows, and Decline, which changes nothing. Shown only while one is waiting.
 */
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
    <Card title="Asking to leave" aside={<Badge tone="warning">{`${requests.length} waiting`}</Badge>}>
      <ul aria-label="Requests to leave" className="divide-y divide-border">
        {requests.map((request) => (
          <RequestRow
            key={request.id}
            title={request.playerName}
            answers={
              <>
                <Sheet
                  title={`${request.teamName} leaving?`}
                  trigger={
                    <>
                      Approve<span className="sr-only"> {request.teamName} leaving</span>
                    </>
                  }
                  triggerVariant="secondary"
                >
                  <WithdrawalConsequences teamName={request.teamName} stageNumber={stageNumber} foursomes={foursomes} />
                  <form action={decideWithdrawal}>
                    <HiddenFields fields={{ leagueId, requestId: request.id, accept: "true" }} />
                    <SubmitButton fullWidth pendingLabel="Approving…" aria-label={`Approve: ${request.teamName} leaves the league`}>
                      Approve: {request.teamName} leaves
                    </SubmitButton>
                  </form>
                </Sheet>
                {keepTeam?.(request)}
                <Decline
                  action={decideWithdrawal}
                  fields={{ leagueId, requestId: request.id, accept: "false" }}
                  label={`Decline ${request.playerName}'s request to leave`}
                />
              </>
            }
          >
            {request.teamName !== request.playerName && <>For {request.teamName}. </>}
            Asked {formatDayOf(request.requestedAt, timeZone)}
          </RequestRow>
        ))}
      </ul>
    </Card>
  );
}
