import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PartnerMessages, partnerSwapData } from "@/components/partner-messages";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { renameLeague, setSubstitutesAllowed } from "@/lib/actions";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { describeScoreFormat, describeStructure, formatDates, isDoubles, typeLabel } from "@/lib/league";
import type { Query } from "@/lib/writes/core";
import { getViewer } from "@/lib/viewer";
import { AddMemberCard, JoinRequestsCard, PlayersCard } from "./entry";
import { ManagersCard } from "./managers";
import { LeagueRefusal, leagueNotices, stageNotices, subsNotices } from "./notices";
import { type Ladder, type League, rosterOf } from "./roster";
import { CurrentStage } from "./stage";
import { TeamsCard, WithdrawalRequestsCard } from "./teams";

export const metadata: Metadata = { title: "League" };

/** Matches the API's limit (League.NameMaxLength). */
const NAME_MAX_LENGTH = 200;

/** One League as a manager runs it. */
export default async function LeaguePage({ params, searchParams }: PageProps<"/manage/leagues/[leagueId]">) {
  const [viewer, { leagueId }, query] = await Promise.all([getViewer(), params, searchParams]);
  if (!viewer.manages || !isId(leagueId)) {
    notFound();
  }

  const { league, ladder, addable, couldManage } = await readLeague(leagueId);
  const { stage } = league;
  const roster = rosterOf(league, ladder);
  const swap = partnerSwapData(league, addable);

  return (
    <>
      <LeagueHeading league={league} />

      {stage ? (
        <CurrentStage league={league} stage={stage} ladder={ladder} swap={swap} query={query} />
      ) : (
        league.structure === "Divisional" && (
          <div>
            <ButtonLink href={`/manage/leagues/${league.id}/start`}>Start the league</ButtonLink>
          </div>
        )
      )}

      <LeagueMessages league={league} ladder={ladder} query={query} />

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <FormatCard league={league} />
        {!ladder?.ended && <SubsCard league={league} query={query} />}
        {stage && <WithdrawalRequestsCard league={league} stageNumber={Number(stage.number)} roster={roster} swap={swap} />}
        <JoinRequestsCard league={league} />
        <PlayersCard league={league} roster={roster} />
        {isDoubles(league.type) && <TeamsCard league={league} roster={roster} swap={swap} />}
        <AddMemberCard league={league} addable={addable} />
        <ManagersCard league={league} couldManage={couldManage} viewerId={viewer.userId} />
      </div>

      <ButtonLink href={clubHref(league.clubId)} variant="ghost" className="md:self-start">
        Back to Manage
      </ButtonLink>
    </>
  );
}

/** The League, its ladder once it has started, and who in the Club could join it or run it. */
async function readLeague(leagueId: string) {
  const api = await apiWithSession();
  const path = { params: { path: { leagueId } } };
  const { data: league, response } = await api.GET("/leagues/{leagueId}", path);
  // 403: a League they can see, but don't run.
  if (response.status === 404 || response.status === 403) {
    notFound();
  }
  if (!league) {
    throw new Error(`GET /leagues/${leagueId} failed with ${response.status}`);
  }

  const [ladder, addable, addableManagers] = await Promise.all([
    league.stage ? api.GET("/leagues/{leagueId}/ladder", path) : null,
    api.GET("/leagues/{leagueId}/addable-players", path),
    api.GET("/leagues/{leagueId}/addable-managers", path),
  ]);
  if (!addable.data) {
    throw new Error(`GET /leagues/${leagueId}/addable-players failed with ${addable.response.status}`);
  }
  if (!addableManagers.data) {
    throw new Error(`GET /leagues/${leagueId}/addable-managers failed with ${addableManagers.response.status}`);
  }
  return { league, ladder: ladder?.data, addable: addable.data.players, couldManage: addableManagers.data.managers };
}

function LeagueHeading({ league }: { league: League }) {
  return (
    // Keyed by the name: a rename remounts it, so the sheet starts closed with the new name.
    <div key={league.name} className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-4xl leading-none font-black break-words">{league.name}</h1>
        <p className="text-fg-muted">
          {league.clubName} · {typeLabel(league.type)}
        </p>
      </div>
      <Sheet title={`Rename ${league.name}`} triggerIcon="pencil" triggerWord="Rename" trigger={`Rename ${league.name}`}>
        <form action={renameLeague} className="flex flex-col gap-4">
          <input type="hidden" name="leagueId" value={league.id} />
          <Field id="league-name" label="League name" hint="Only the name changes: players, requests and format stay.">
            {(control) => (
              <Input {...control} name="name" required maxLength={NAME_MAX_LENGTH} autoComplete="off" defaultValue={league.name} />
            )}
          </Field>
          <SubmitButton fullWidth pendingLabel="Saving…">
            Save name
          </SubmitButton>
        </form>
      </Sheet>
    </div>
  );
}

function LeagueMessages({ league, ladder, query }: { league: League; ladder: Ladder | undefined; query: Query }) {
  const leagueNotice = leagueNotices.read(query);
  const stageNotice = stageNotices.read(query);
  return (
    <>
      {stageNotice && ladder?.stage && (
        <p role="status" className="rounded-md border border-success bg-success-muted px-4 py-3 text-sm">
          {stageNotice.words({ ended: ladder.ended, stage: ladder.stage })}
        </p>
      )}
      {leagueNotice?.code === "started" && league.stage && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {leagueNotice.words({ name: league.name, endDate: league.stage.endDate })}
        </p>
      )}

      <PartnerMessages query={query} />

      {leagueNotice?.code === "created" && (
        <p role="status" className="rounded-md border border-border bg-surface-muted px-4 py-3 text-sm">
          {leagueNotice.words(league.name)}
        </p>
      )}
      <LeagueRefusal query={query} />
    </>
  );
}

function FormatCard({ league }: { league: League }) {
  return (
    <Card title="Format">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">Runs</dt>
        <dd>{formatDates(league.startDate, league.endDate)}</dd>
        <dt className="text-fg-muted">Structure</dt>
        <dd>{describeStructure(league)}</dd>
        <dt className="text-fg-muted">Score</dt>
        <dd>{describeScoreFormat(league.scoreFormat)}</dd>
      </dl>
    </Card>
  );
}

/** Subs can be turned on or off at any time until the League has ended. */
function SubsCard({ league, query }: { league: League; query: Query }) {
  const notice = subsNotices.read(query);
  return (
    <Card
      title="Subs"
      aside={<Badge tone={league.substitutesAllowed ? "success" : "neutral"}>{league.substitutesAllowed ? "Allowed" : "Off"}</Badge>}
    >
      <div className="flex flex-col gap-3">
        {notice && (
          <p role="status" className="rounded-md border border-success bg-success-muted px-3 py-2 text-sm">
            {notice.words}
          </p>
        )}
        <p className="text-sm text-fg-muted">
          {league.substitutesAllowed
            ? "If a player can't make a game, someone from the club can play it for them. The players name the sub, and so can you."
            : "Nobody can bring in a new sub. Any already named still play, and you or the players can take them out."}
        </p>
        <form action={setSubstitutesAllowed}>
          <input type="hidden" name="leagueId" value={league.id} />
          <input type="hidden" name="allowed" value={league.substitutesAllowed ? "false" : "true"} />
          <SubmitButton variant="secondary" fullWidth pendingLabel="Saving…">
            {league.substitutesAllowed ? "Turn subs off" : "Allow subs"}
          </SubmitButton>
        </form>
      </div>
    </Card>
  );
}
