import { leagueManagerWords } from "@/words/league-management";
import type { ReactNode } from "react";
import { PartnerSheet } from "@/components/partner-sheet";
import { TeamPairingForm } from "@/components/team-pairing-form";
import { WithdrawalRequests } from "@/components/withdrawal-requests";
import { ActionRow } from "@/components/ui/action-row";
import { Card } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { SubmitIconButton } from "@/components/ui/icon-button";
import { unpairTeam } from "@/lib/actions/league-teams";
import { isDoubles } from "@/lib/league";
import { type League, PlaceBadge, PlaceMark, type Roster } from "./roster";
import type { PartnerSwap } from "@/components/partner-messages";

export function TeamsCard({ league, roster, swap }: { league: League; roster: Roster; swap: PartnerSwap }): ReactNode {
  const unpaired = league.participants.filter((participant) => participant.teamId === null);
  return (
    <Card title={leagueManagerWords.teams(league.teams.length)}>
      {league.teams.length === 0 ? (
        <p className="text-sm text-fg-muted">{leagueManagerWords.noTeams}</p>
      ) : (
        <ul aria-label={leagueManagerWords.roster} className="divide-y divide-border">
          {league.teams.map((team) => {
            const names = roster.teamName(team.id);
            return (
              <ActionRow
                key={team.id}
                mark={<PlaceMark league={league} teamId={team.id} />}
                title={
                  <>
                    {names} <PlaceBadge league={league} teamId={team.id} /> {swap.leavingBadge(team.id)}
                  </>
                }
                actions={
                  <>
                    {roster.canWithdraw(team.id) && (
                      <PartnerSheet leagueId={league.id} team={swap.team(team.id)} {...swap.sheet} trigger="icon" />
                    )}
                    {roster.canLeave(team.id) && (
                      <form action={unpairTeam}>
                        <input type="hidden" name="leagueId" value={league.id} />
                        <input type="hidden" name="teamId" value={team.id} />
                        <SubmitIconButton icon="unlink" word={leagueManagerWords.unpair} label={leagueManagerWords.unpairNamed(names)} />
                      </form>
                    )}
                  </>
                }
              />
            );
          })}
        </ul>
      )}
      <div className="mt-4">
        <Section id="unpaired" title={leagueManagerWords.withoutPartner} count={unpaired.length}>
          {unpaired.length === 0 ? (
            <p className="text-sm text-fg-muted">{leagueManagerWords.allPaired}</p>
          ) : (
            <ul aria-label={leagueManagerWords.singles} className="text-sm">
              {unpaired.map((participant) => (
                <li key={participant.playerId}>{participant.name}</li>
              ))}
            </ul>
          )}
          {unpaired.length >= 2 && (
            <TeamPairingForm
              // A new list after a pairing remounts the form, so it doesn't keep the paired Players' ids.
              key={unpaired.map((participant) => participant.playerId).join()}
              leagueId={league.id}
              mixed={league.type === "DoublesMix"}
              players={unpaired.map(({ playerId, name, gender }) => ({ playerId, name, gender }))}
            />
          )}
        </Section>
      </div>
    </Card>
  );
}

export function WithdrawalRequestsCard({
  league,
  stageNumber,
  roster,
  swap,
}: {
  league: League;
  stageNumber: number;
  roster: Roster;
  swap: PartnerSwap;
}): ReactNode {
  return (
    <WithdrawalRequests
      leagueId={league.id}
      stageNumber={stageNumber}
      foursomes={league.type === "Foursomes"}
      timeZone={league.timeZone}
      keepTeam={(request) =>
        // Not while the other Player leaves at the close: the API would refuse it (`already-leaving`).
        isDoubles(league.type) &&
        request.playerId &&
        roster.canWithdraw(request.teamId) &&
        [null, request.playerId].includes(swap.team(request.teamId).leavingPlayerId) ? (
          <PartnerSheet
            leagueId={league.id}
            team={swap.team(request.teamId)}
            {...swap.sheet}
            leaving={request.playerId}
            trigger={leagueManagerWords.keepTeam}
          />
        ) : null
      }
      requests={league.withdrawalRequests.map((request) => ({
        id: request.id,
        teamId: request.teamId,
        playerId: request.playerId ?? null,
        playerName: request.playerName,
        teamName: roster.teamName(request.teamId) || request.playerName,
        requestedAt: request.requestedAt,
      }))}
    />
  );
}
