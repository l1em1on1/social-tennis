import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatDates } from "@/lib/dates";
import { PartnerMessages, partnerSwapData } from "@/components/partner-messages";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { DoneState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { SwitchForm } from "@/components/ui/switch-form";
import { renameLeague, setSubstitutesAllowed } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { describeScoreFormat, describeStructure, isDoubles, typeLabel } from "@/lib/league";
import type { Query } from "@/lib/writes/core";
import { getViewer } from "@/lib/viewer";
import { AddMemberCard, JoinRequestsCard, PlayersCard } from "./entry";
import { LeagueManagers } from "./managers";
import { LeagueRefusal, leagueNotices, stageNotices, subsNotices } from "./notices";
import { type Ladder, type League, rosterOf } from "./roster";
import { CurrentStage } from "./stage";
import { TeamsCard, WithdrawalRequestsCard } from "./teams";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "League" };

type Schemas = components["schemas"];

/** Matches the API's limit (League.NameMaxLength). */
const NAME_MAX_LENGTH = 200;

/** One League as a manager runs it. */
export default async function LeaguePage({ params, searchParams }: PageProps<"/manage/leagues/[leagueId]">): Promise<ReactNode> {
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
      <BackLink href={clubHref(league.clubId)}>Back to Manage</BackLink>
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
        {stage && <WithdrawalRequestsCard league={league} stageNumber={stage.number} roster={roster} swap={swap} />}
        <JoinRequestsCard league={league} />
        <PlayersCard league={league} roster={roster} />
        {isDoubles(league.type) && <TeamsCard league={league} roster={roster} swap={swap} />}
        <AddMemberCard league={league} addable={addable} />
        <LeagueManagers league={league} couldManage={couldManage} viewerId={viewer.userId} />
      </div>
    </>
  );
}

/** What the page reads of a League. */
interface LeagueRead {
  league: League;
  /** Its open Stage's ladder, once it has started. */
  ladder: Ladder | undefined;
  /** Who in the Club could be put in it. */
  addable: Schemas["AddablePlayer"][];
  /** Who could be given it to run. */
  couldManage: Schemas["LeagueAddableManager"][];
}

/** The League, its ladder once it has started, and who in the Club could join it or run it. */
async function readLeague(leagueId: string): Promise<LeagueRead> {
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

/** The League's name, Club and type, with its rename. */
function LeagueHeading({ league }: { league: League }): ReactNode {
  return (
    // Keyed by the name: a rename remounts it, so the sheet starts closed with the new name.
    <div key={league.name} className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle>{league.name}</PageTitle>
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

/** What the last write on this page came to: a Stage closed, the League started, a partner swapped, or a refusal. */
function LeagueMessages({ league, ladder, query }: { league: League; ladder: Ladder | undefined; query: Query }): ReactNode {
  const leagueNotice = leagueNotices.read(query);
  const stageNotice = stageNotices.read(query);
  return (
    <>
      {stageNotice && ladder?.stage && (
        <DoneState tone="success">{stageNotice.words({ ended: ladder.ended, stage: ladder.stage })}</DoneState>
      )}
      {leagueNotice?.code === "started" && league.stage && (
        <DoneState>{leagueNotice.words({ name: league.name, endDate: league.stage.endDate })}</DoneState>
      )}

      <PartnerMessages query={query} />

      {leagueNotice?.code === "created" && <DoneState>{leagueNotice.words(league.name)}</DoneState>}
      <LeagueRefusal query={query} />
    </>
  );
}

/** How the League is set up: its dates, structure and score format. */
function FormatCard({ league }: { league: League }): ReactNode {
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
function SubsCard({ league, query }: { league: League; query: Query }): ReactNode {
  const notice = subsNotices.read(query);
  return (
    <Card title="Subs" aria-label="Subs">
      <div className="flex flex-col gap-3">
        {notice && (
          <DoneState tone="success" compact>
            {notice.words}
          </DoneState>
        )}
        <SwitchForm
          action={setSubstitutesAllowed}
          fields={{ leagueId: league.id, allowed: String(!league.substitutesAllowed) }}
          label="Players can bring in a sub"
          on={league.substitutesAllowed}
        >
          {league.substitutesAllowed
            ? "If a player can't make a game, someone from the club can play it for them. The players name the sub, and so can you."
            : "Nobody can bring in a new sub. Any already named still play, and you or the players can take them out."}
        </SwitchForm>
      </div>
    </Card>
  );
}
