import type { ReactNode } from "react";
import { formatDayOf } from "@/lib/dates";
import { WithdrawalConsequences } from "@/components/withdrawal-requests";
import { ActionRow } from "@/components/ui/action-row";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { RemoveSheet } from "@/components/ui/remove-sheet";
import { Approve, Decline, RequestRow } from "@/components/ui/request-row";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  addLeagueParticipant,
  approveLeagueJoinRequest,
  rejectLeagueJoinRequest,
  removeLeagueParticipant,
  withdrawTeam,
} from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import { type League, PlaceBadge, PlaceMark, type Roster } from "./roster";

type JoinRequest = League["joinRequests"][number];

/** Who a request to join is for: "Ann", or "Ann with Bob" when it names a partner. */
const whoAsked = (request: JoinRequest): string => (request.partner ? `${request.name} with ${request.partner.name}` : request.name);

/**
 * Whether a pair asking for a mixed doubles League are both men or both women, for the manager to notice. A Gender not
 * given says nothing.
 */
const mixedOfOneGender = (league: League, request: JoinRequest): boolean =>
  league.type === "DoublesMix" && request.gender !== null && request.gender === request.partner?.gender;

/** The requests to join this League that were turned down. */
const rejectedIn = (league: League): League["joinRequests"] => league.joinRequests.filter((request) => request.status === "Rejected");

/** Who's asked to join, to approve or decline, then those declined. */
export function JoinRequestsCard({ league }: { league: League }): ReactNode {
  const pending = league.joinRequests.filter((request) => request.status === "Pending");
  const rejected = rejectedIn(league);
  return (
    <Card
      title="Join requests"
      aria-label="Join requests"
      aside={pending.length > 0 && <Badge tone="warning">{`${pending.length} waiting`}</Badge>}
    >
      {pending.length === 0 ? (
        <p className="text-sm text-fg-muted">Nobody is waiting.</p>
      ) : (
        <ul className="divide-y divide-border">
          {pending.map((request) => (
            <RequestRow
              key={request.playerId}
              title={whoAsked(request)}
              answers={
                <>
                  <Approve
                    action={approveLeagueJoinRequest}
                    fields={{ leagueId: league.id, playerId: request.playerId }}
                    label={`Approve ${whoAsked(request)}`}
                  />
                  <Decline
                    action={rejectLeagueJoinRequest}
                    fields={{ leagueId: league.id, playerId: request.playerId }}
                    label={`Decline ${whoAsked(request)}`}
                  />
                </>
              }
            >
              <p>
                {request.partner ? "Asked together" : "Asked"} {formatDayOf(request.requestedAt, league.timeZone)}
              </p>
              {mixedOfOneGender(league, request) && (
                <p>Both are the same gender. A mixed doubles team is usually a man and a woman, but you can still approve them.</p>
              )}
            </RequestRow>
          ))}
        </ul>
      )}
      {rejected.length > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          <p className="text-sm font-medium">Declined</p>
          <ul aria-label="Declined requests" className="text-sm text-fg-muted">
            {rejected.map((request) => (
              <li key={request.playerId}>{whoAsked(request)}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/** Who's in the League, each to remove or, once their Team is on the ladder, to withdraw. */
export function PlayersCard({ league, roster }: { league: League; roster: Roster }): ReactNode {
  const turnedDown = new Set(rejectedIn(league).map((request) => request.playerId));
  return (
    <Card title={`Players (${league.participants.length})`}>
      {league.participants.length === 0 ? (
        <EmptyState
          title="No players yet"
          description="Approve requests above, or add club members below. They don't need to have signed in."
        />
      ) : (
        <ul aria-label="Players in the league" className="divide-y divide-border">
          {league.participants.map((participant) => (
            <ActionRow
              key={participant.playerId}
              mark={<PlaceMark league={league} teamId={participant.teamId} />}
              title={
                <>
                  {participant.name} <PlaceBadge league={league} teamId={participant.teamId} />
                </>
              }
              actions={
                <>
                  {/* On the ladder, leaving is a Withdrawal. */}
                  {league.stage && participant.teamId && roster.canWithdraw(participant.teamId) && (
                    <WithdrawSheet
                      league={league}
                      stageNumber={league.stage.number}
                      teamId={participant.teamId}
                      teamName={roster.teamName(participant.teamId)}
                    />
                  )}
                  {roster.canLeave(participant.teamId) && (
                    <RemoveSheet
                      label={`Remove ${participant.name}`}
                      title={`Remove ${participant.name}?`}
                      action={removeLeagueParticipant}
                      fields={{ leagueId: league.id, playerId: participant.playerId }}
                      confirm="Remove from league"
                    >
                      {participant.name} will no longer be in {league.name}.{" "}
                      {/* The API keeps a rejected request and refuses another, so only a manager can add them back. */}
                      {turnedDown.has(participant.playerId)
                        ? "Their request to join was declined, so they can't ask again, but you can add them back."
                        : "They can ask to join again, or you can add them back."}
                    </RemoveSheet>
                  )}
                </>
              }
            >
              Joined {formatDayOf(participant.joinedAt, league.timeZone)}
            </ActionRow>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Withdrawing a Team on the ladder, behind a sheet that says what happens to its Games. */
function WithdrawSheet({
  league,
  stageNumber,
  teamId,
  teamName,
}: {
  league: League;
  stageNumber: number;
  teamId: string;
  teamName: string;
}): ReactNode {
  return (
    <Sheet title={`Withdraw ${teamName}?`} triggerIcon="leave" triggerTone="danger" triggerWord="Withdraw" trigger={`Withdraw ${teamName}`}>
      <WithdrawalConsequences teamName={teamName} stageNumber={stageNumber} foursomes={league.type === "Foursomes"} />
      <form action={withdrawTeam}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="teamId" value={teamId} />
        <SubmitButton variant="danger" fullWidth pendingLabel="Withdrawing…">
          Withdraw from the league
        </SubmitButton>
      </form>
    </Sheet>
  );
}

/** Adding a Club member straight into the League, or why there's nobody to add. */
export function AddMemberCard({ league, addable }: { league: League; addable: components["schemas"]["AddablePlayer"][] }): ReactNode {
  return (
    <Card title="Add a club member">
      {addable.length === 0 ? (
        <p className="text-sm text-fg-muted">
          Every member of {league.clubName} is in this league.{" "}
          {league.runsClub ? "Add new players to the club on Manage first." : "A manager of the club adds new players to it."}
        </p>
      ) : (
        <form action={addLeagueParticipant} className="flex flex-col gap-3">
          <input type="hidden" name="leagueId" value={league.id} />
          <Field id="add-participant" label="Player" hint="Added straight in, with no request to approve.">
            {(control) => (
              <Select {...control} name="playerId" required defaultValue="">
                <option value="" disabled>
                  Pick a player…
                </option>
                {addable.map((member) => (
                  <option key={member.playerId} value={member.playerId}>
                    {member.email ? `${member.name} (${member.email})` : member.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" pendingLabel="Adding…">
            Add to league
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
