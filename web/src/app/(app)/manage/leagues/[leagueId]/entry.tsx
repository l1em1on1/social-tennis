import { leagueManagerWords } from "@/words/league-management";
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
} from "@/lib/actions/league-entry";
import { withdrawTeam } from "@/lib/actions/league-withdrawals";
import type { components } from "@/lib/api/schema";
import { type League, PlaceBadge, PlaceMark, type Roster } from "./roster";

type JoinRequest = League["joinRequests"][number];

const whoAsked = (request: JoinRequest): string =>
  request.partner ? leagueManagerWords.pair({ player: request.name, partner: request.partner.name }) : request.name;

const mixedOfOneGender = (league: League, request: JoinRequest): boolean =>
  league.type === "DoublesMix" && request.gender !== null && request.gender === request.partner?.gender;

const rejectedIn = (league: League): League["joinRequests"] => league.joinRequests.filter((request) => request.status === "Rejected");

export function JoinRequestsCard({ league }: { league: League }): ReactNode {
  const pending = league.joinRequests.filter((request) => request.status === "Pending");
  const rejected = rejectedIn(league);
  return (
    <Card
      title={leagueManagerWords.requests}
      aria-label={leagueManagerWords.requests}
      aside={pending.length > 0 && <Badge tone="warning">{leagueManagerWords.waiting(pending.length)}</Badge>}
    >
      {pending.length === 0 ? (
        <p className="text-sm text-fg-muted">{leagueManagerWords.noRequests}</p>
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
                    label={leagueManagerWords.approve(whoAsked(request))}
                  />
                  <Decline
                    action={rejectLeagueJoinRequest}
                    fields={{ leagueId: league.id, playerId: request.playerId }}
                    label={leagueManagerWords.decline(whoAsked(request))}
                  />
                </>
              }
            >
              <p>
                {(request.partner ? leagueManagerWords.askedTogetherOn : leagueManagerWords.askedOn)(
                  formatDayOf(request.requestedAt, league.timeZone),
                )}
              </p>
              {mixedOfOneGender(league, request) && <p>{leagueManagerWords.mixed}</p>}
            </RequestRow>
          ))}
        </ul>
      )}
      {rejected.length > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          <p className="text-sm font-medium">{leagueManagerWords.declined}</p>
          <ul aria-label={leagueManagerWords.pastRequests} className="text-sm text-fg-muted">
            {rejected.map((request) => (
              <li key={request.playerId}>{whoAsked(request)}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function PlayersCard({ league, roster }: { league: League; roster: Roster }): ReactNode {
  const turnedDown = new Set(rejectedIn(league).map((request) => request.playerId));
  return (
    <Card title={leagueManagerWords.players(league.participants.length)}>
      {league.participants.length === 0 ? (
        <EmptyState title={leagueManagerWords.empty} description={leagueManagerWords.addHelp} />
      ) : (
        <ul aria-label={leagueManagerWords.inLeague} className="divide-y divide-border">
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
                      label={leagueManagerWords.remove(participant.name)}
                      title={leagueManagerWords.confirmRemove(participant.name)}
                      action={removeLeagueParticipant}
                      fields={{ leagueId: league.id, playerId: participant.playerId }}
                      confirm={leagueManagerWords.removeAction}
                    >
                      {leagueManagerWords.removed({ player: participant.name, league: league.name })}{" "}
                      {/* The API keeps a rejected request and refuses another, so only a manager can add them back. */}
                      {turnedDown.has(participant.playerId) ? leagueManagerWords.declinedHelp : leagueManagerWords.rejoin}
                    </RemoveSheet>
                  )}
                </>
              }
            >
              {leagueManagerWords.joined(formatDayOf(participant.joinedAt, league.timeZone))}
            </ActionRow>
          ))}
        </ul>
      )}
    </Card>
  );
}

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
    <Sheet
      title={leagueManagerWords.confirmWithdraw(teamName)}
      triggerIcon="leave"
      triggerTone="danger"
      triggerWord={leagueManagerWords.withdraw}
      trigger={leagueManagerWords.withdrawNamed(teamName)}
    >
      <WithdrawalConsequences teamName={teamName} stageNumber={stageNumber} foursomes={league.type === "Foursomes"} />
      <form action={withdrawTeam}>
        <input type="hidden" name="leagueId" value={league.id} />
        <input type="hidden" name="teamId" value={teamId} />
        <SubmitButton variant="danger" fullWidth pendingLabel={leagueManagerWords.withdrawing}>
          {leagueManagerWords.leave}
        </SubmitButton>
      </form>
    </Sheet>
  );
}

export function AddMemberCard({ league, addable }: { league: League; addable: components["schemas"]["AddablePlayer"][] }): ReactNode {
  return (
    <Card title={leagueManagerWords.addMember}>
      {addable.length === 0 ? (
        <p className="text-sm text-fg-muted">
          {leagueManagerWords.allIn(league.clubName)} {league.runsClub ? leagueManagerWords.addOnManage : leagueManagerWords.askManager}
        </p>
      ) : (
        <form action={addLeagueParticipant} className="flex flex-col gap-3">
          <input type="hidden" name="leagueId" value={league.id} />
          <Field id="add-participant" label={leagueManagerWords.player} hint={leagueManagerWords.direct}>
            {(control) => (
              <Select {...control} name="playerId" required defaultValue="">
                <option value="" disabled>
                  {leagueManagerWords.pick}
                </option>
                {addable.map((member) => (
                  <option key={member.playerId} value={member.playerId}>
                    {member.email ? `${member.name} (${member.email})` : member.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SubmitButton variant="secondary" pendingLabel={leagueManagerWords.adding}>
            {leagueManagerWords.add}
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
