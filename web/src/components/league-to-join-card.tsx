import { leagueWords as words } from "@/words/leagues";
import type { ReactNode } from "react";
import { LeagueSetupLines } from "@/components/league-setup-lines";
import { NamedAsPartner, TakeBackRequest } from "@/components/league-partner-request";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { askToJoinLeague } from "@/lib/actions/league-entry";
import type { components } from "@/lib/api/schema";
import { formatDayOf } from "@/lib/dates";
import { typeLabel } from "@/words/league-setup";

type PlayerLeague = components["schemas"]["PlayerLeague"];

function JoinState({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const partners = league.partnerCandidates;
  const request = league.joinRequest;
  if (request?.status === "Pending") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">
          <Badge tone="warning">{words.sent}</Badge>{" "}
          <span className="text-fg-muted">
            {words.request({ partner: request.partnerName, date: formatDayOf(request.requestedAt, league.timeZone) })}
          </span>
        </p>
        <TakeBackRequest league={league} askerId={playerId} label={words.cancelJoin(league.name)} />
      </div>
    );
  }
  if (request?.status === "Rejected") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">
          <Badge tone="danger">{words.rejected}</Badge> <span className="text-fg-muted">{words.turnedDown}</span>
        </p>
        <NamedAsPartner league={league} />
      </div>
    );
  }
  if (league.partnerRequest) {
    return <NamedAsPartner league={league} />;
  }
  return (
    <form action={askToJoinLeague} className="flex flex-col gap-3">
      <input type="hidden" name="leagueId" value={league.id} />
      <input type="hidden" name="playerId" value={playerId} />
      {partners && partners.length > 0 && (
        <Field id={`partner-${league.id}`} label={words.partnerLabel} hint={words.partnerHint}>
          {(control) => (
            <Combobox
              {...control}
              name="partnerId"
              listLabel={words.members}
              placeholder={words.placeholder}
              options={partners.map((partner) => ({ value: partner.playerId, label: partner.name }))}
            />
          )}
        </Field>
      )}
      <div>
        <SubmitButton pendingLabel={words.asking} aria-label={words.askLabel(league.name)}>
          {words.ask}
        </SubmitButton>
      </div>
    </form>
  );
}

export function LeagueToJoinCard({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  return (
    <Card title={league.name} aria-label={league.name}>
      <div className="flex flex-col gap-3">
        <div className="text-sm text-fg-muted">
          <p>{typeLabel(league.type)}</p>
          <LeagueSetupLines setup={league} />
          {league.stage && <p>{words.started}</p>}
        </div>
        <JoinState league={league} playerId={playerId} />
      </div>
    </Card>
  );
}
