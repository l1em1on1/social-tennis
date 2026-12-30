import { homeWords } from "@/words/home";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { PlayerForm } from "@/components/player-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";
import { askToJoinClub } from "@/lib/actions/players";
import { apiWithSession } from "@/lib/api/server";
import { isJoinCode, joinPath } from "@/lib/join";
import { getViewer } from "@/lib/viewer";
import { PageColumn } from "@/components/shell/page-column";
import { welcomeNotices } from "@/app/(app)/notices";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: homeWords.join };

/**
 * Opening the link changes nothing, since chat apps fetch links for their
 * previews: asking to join takes a button. A link that's off, reset or never
 * existed says only that it doesn't work.
 */
export default async function JoinPage({ params, searchParams }: PageProps<"/join/[code]">): Promise<ReactNode> {
  const [{ code }, query, viewer, api] = await Promise.all([params, searchParams, getViewer(), apiWithSession()]);
  const welcome = welcomeNotices.read(query);
  const lookup = isJoinCode(code) ? await api.POST("/join-links/club", { body: { code } }) : null;
  if (lookup && !lookup.data && lookup.response.status !== 404) {
    throw new Error(`POST /join-links/club failed with ${lookup.response.status}`);
  }
  const club = lookup?.data;

  if (!club) {
    return (
      <PageColumn>
        <PageTitle>{homeWords.join}</PageTitle>
        <Card title={homeWords.expired}>
          <p className="text-fg-muted">{homeWords.askManager}</p>
          <ButtonLink href="/" variant="secondary" className="mt-4">{homeWords.home}</ButtonLink>
        </Card>
      </PageColumn>
    );
  }

  const { actingPlayer } = viewer;
  const membership = actingPlayer?.clubs.find((candidate) => candidate.id === club.clubId);
  return (
    <PageColumn>
      <PageTitle>{homeWords.joinClub(club.clubName)}</PageTitle>

      {!actingPlayer ? (
        <Card title={homeWords.welcome}>
          {welcome && (
            <div className="mb-4">
              <ErrorState {...welcome.words} />
            </div>
          )}
          <PlayerForm
            id="welcome-name"
            label={homeWords.name}
            hint={homeWords.hint}
            submitLabel={homeWords.save}
            from={joinPath(code)}
          />
        </Card>
      ) : membership?.approved ? (
        <Card title={homeWords.member}>
          <p className="text-fg-muted">
            {homeWords.already({name:actingPlayer.name,club:club.clubName})}</p>
          <ButtonLink href="/" variant="secondary" className="mt-4">{homeWords.home}</ButtonLink>
        </Card>
      ) : membership ? (
        <Card title={homeWords.approval}>
          <p className="text-fg-muted">{homeWords.passed({name:actingPlayer.name,club:club.clubName})}</p>
        </Card>
      ) : (
        <Card title={homeWords.ask}>
          <p className="text-fg-muted">{homeWords.askHint}</p>
          <form action={askToJoinClub} className="mt-4">
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="playerId" value={actingPlayer.id} />
            <SubmitButton fullWidth pendingLabel={homeWords.asking}>{homeWords.submit(club.clubName)}
            </SubmitButton>
          </form>
          {viewer.players.length > 1 && (
            <p className="mt-3 text-sm text-fg-muted">{homeWords.acting(actingPlayer.name)}</p>
          )}
        </Card>
      )}
    </PageColumn>
  );
}
