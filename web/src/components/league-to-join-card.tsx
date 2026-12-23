import type { ReactNode } from "react";
import { LeagueSetupLines } from "@/components/league-setup-lines";
import { NamedAsPartner, TakeBackRequest } from "@/components/league-partner-request";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { askToJoinLeague } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import { formatDayOf } from "@/lib/dates";
import { typeLabel } from "@/lib/league";

type PlayerLeague = components["schemas"]["PlayerLeague"];

/**
 * What the Player can do about a League they aren't in, or what became of
 * asking. In a doubles League they may name a partner, and someone may
 * have named them: either of the two can take that request back.
 */
function JoinState({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  const partners = league.partnerCandidates;
  const request = league.joinRequest;
  const asked = request?.partnerName ? ` with ${request.partnerName}` : "";
  if (request?.status === "Pending") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">
          <Badge tone="warning">Request sent</Badge>{" "}
          <span className="text-fg-muted">
            You asked{asked} on {formatDayOf(request.requestedAt, league.timeZone)}. A manager decides.
          </span>
        </p>
        <TakeBackRequest league={league} askerId={playerId} label={`Take back the request to join ${league.name}`} />
      </div>
    );
  }
  if (request?.status === "Rejected") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">
          <Badge tone="danger">Not accepted</Badge>{" "}
          <span className="text-fg-muted">
            A manager turned this one down. If you think that&apos;s a mistake, ask them: they can still add you.
          </span>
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
        <Field
          id={`partner-${league.id}`}
          label="Partner (optional)"
          hint="Agreed to play with someone? Name them here. Leave it empty to join alone, and the manager pairs you up."
        >
          {(control) => (
            <Combobox
              {...control}
              name="partnerId"
              listLabel="Club members"
              placeholder="Type a name…"
              options={partners.map((partner) => ({ value: partner.playerId, label: partner.name }))}
            />
          )}
        </Field>
      )}
      <div>
        <SubmitButton pendingLabel="Asking…" aria-label={`Ask to join ${league.name}`}>
          Ask to join
        </SubmitButton>
      </div>
    </form>
  );
}

/** A League at the Player's Club they aren't in, on Leagues: how it's played, then asking to join. */
export function LeagueToJoinCard({ league, playerId }: { league: PlayerLeague; playerId: string }): ReactNode {
  return (
    <Card title={league.name} aria-label={league.name}>
      <div className="flex flex-col gap-3">
        <div className="text-sm text-fg-muted">
          <p>{typeLabel(league.type)}</p>
          <LeagueSetupLines setup={league} />
          {league.stage && <p>Already started: if you join now, you wait for a place on the ladder.</p>}
        </div>
        <JoinState league={league} playerId={playerId} />
      </div>
    </Card>
  );
}
