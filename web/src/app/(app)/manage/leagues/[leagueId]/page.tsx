import { ladderWords } from "@/words/ladder";
import { leagueManagerWords } from "@/words/league-management";
import { DeleteCompetition } from "@/components/delete-competition";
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
import { renameLeague, setConfirmScores, setSubstitutesAllowed } from "@/lib/actions/leagues";
import type { components } from "@/lib/api/schema";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { isDoubles } from "@/lib/league";
import { describeScoreFormat, describeStructure, typeLabel } from "@/words/league-setup";
import type { Query } from "@/lib/writes/core";
import { getViewer } from "@/lib/viewer";
import { AddMemberCard, JoinRequestsCard, PlayersCard } from "./entry";
import { LeagueManagers } from "./managers";
import { confirmScoresNotices, leagueNotices, stageNotices, subsNotices } from "@/words/league-notices";
import { LeagueRefusal } from "./notices";
import { type Ladder, type League, rosterOf } from "./roster";
import { CurrentStage } from "./stage";
import { TeamsCard, WithdrawalRequestsCard } from "./teams";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: leagueManagerWords.title };

type Schemas = components["schemas"];

/** Matches the API's limit (League.NameMaxLength). */
const NAME_MAX_LENGTH = 200;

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
      <BackLink href={clubHref(league.clubId)}>{leagueManagerWords.back}</BackLink>
      <LeagueHeading league={league} />

      {stage ? (
        <CurrentStage league={league} stage={stage} ladder={ladder} swap={swap} query={query} />
      ) : (
        league.structure === "Divisional" && (
          <div>
            <ButtonLink href={`/manage/leagues/${league.id}/start`}>{leagueManagerWords.start}</ButtonLink>
          </div>
        )
      )}

      <LeagueMessages league={league} ladder={ladder} query={query} />

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start">
        <FormatCard league={league} />
        {!ladder?.ended && <SubsCard league={league} query={query} />}
        {!ladder?.ended && <ConfirmScoresCard league={league} query={query} />}
        {stage && <WithdrawalRequestsCard league={league} stageNumber={stage.number} roster={roster} swap={swap} />}
        <JoinRequestsCard league={league} />
        <PlayersCard league={league} roster={roster} />
        {isDoubles(league.type) && <TeamsCard league={league} roster={roster} swap={swap} />}
        <AddMemberCard league={league} addable={addable} />
        <LeagueManagers league={league} couldManage={couldManage} viewerId={viewer.userId} />
      </div>
      {viewer.admin && (
        <DeleteCompetition
          kind="league"
          competition={{ id: league.id, name: league.name, clubId: league.clubId, clubName: league.clubName }}
        />
      )}
    </>
  );
}

interface LeagueRead {
  league: League;
  ladder: Ladder | undefined;
  addable: Schemas["AddablePlayer"][];
  couldManage: Schemas["LeagueAddableManager"][];
}

async function readLeague(leagueId: string): Promise<LeagueRead> {
  const api = await apiWithSession();
  const path = { params: { path: { leagueId } } };
  const { data: league, response } = await api.GET("/leagues/{leagueId}", path);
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
      <Sheet
        title={leagueManagerWords.renameNamed(league.name)}
        triggerIcon="pencil"
        triggerWord={leagueManagerWords.rename}
        trigger={leagueManagerWords.renameNamed(league.name)}
      >
        <form action={renameLeague} className="flex flex-col gap-4">
          <input type="hidden" name="leagueId" value={league.id} />
          <Field id="league-name" label={leagueManagerWords.name} hint={leagueManagerWords.nameHint}>
            {(control) => (
              <Input {...control} name="name" required maxLength={NAME_MAX_LENGTH} autoComplete="off" defaultValue={league.name} />
            )}
          </Field>
          <SubmitButton fullWidth pendingLabel={leagueManagerWords.saving}>
            {leagueManagerWords.save}
          </SubmitButton>
        </form>
      </Sheet>
    </div>
  );
}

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

function FormatCard({ league }: { league: League }): ReactNode {
  return (
    <Card title={leagueManagerWords.format}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">{leagueManagerWords.runs}</dt>
        <dd>{formatDates(league.startDate, league.endDate)}</dd>
        <dt className="text-fg-muted">{leagueManagerWords.structure}</dt>
        <dd>{describeStructure(league)}</dd>
        <dt className="text-fg-muted">{leagueManagerWords.score}</dt>
        <dd>{describeScoreFormat(league.scoreFormat)}</dd>
      </dl>
    </Card>
  );
}

function ConfirmScoresCard({ league, query }: { league: League; query: Query }): ReactNode {
  const notice = confirmScoresNotices.read(query);
  return (
    <Card title={leagueManagerWords.confirmation} aria-label={leagueManagerWords.confirmation}>
      <div className="flex flex-col gap-3">
        {notice && (
          <DoneState tone="success" compact>
            {notice.words}
          </DoneState>
        )}
        <SwitchForm
          action={setConfirmScores}
          fields={{ leagueId: league.id, confirm: String(!league.confirmScores) }}
          label={ladderWords.confirm}
          on={league.confirmScores}
        >
          {league.confirmScores ? leagueManagerWords.confirmOn : leagueManagerWords.confirmOff}
        </SwitchForm>
      </div>
    </Card>
  );
}

function SubsCard({ league, query }: { league: League; query: Query }): ReactNode {
  const notice = subsNotices.read(query);
  return (
    <Card title={leagueManagerWords.subs} aria-label={leagueManagerWords.subs}>
      <div className="flex flex-col gap-3">
        {notice && (
          <DoneState tone="success" compact>
            {notice.words}
          </DoneState>
        )}
        <SwitchForm
          action={setSubstitutesAllowed}
          fields={{ leagueId: league.id, allowed: String(!league.substitutesAllowed) }}
          label={leagueManagerWords.allowSubs}
          on={league.substitutesAllowed}
        >
          {league.substitutesAllowed ? leagueManagerWords.subsOn : leagueManagerWords.subsOff}
        </SwitchForm>
      </div>
    </Card>
  );
}
