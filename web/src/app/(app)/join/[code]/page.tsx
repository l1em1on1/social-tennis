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

export const metadata: Metadata = { title: "Join a club" };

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
        <PageTitle>Join a club</PageTitle>
        <Card title="This link doesn't work any more">
          <p className="text-fg-muted">Ask your club&apos;s manager for a new one.</p>
          <ButtonLink href="/" variant="secondary" className="mt-4">
            Go to Home
          </ButtonLink>
        </Card>
      </PageColumn>
    );
  }

  const { actingPlayer } = viewer;
  const membership = actingPlayer?.clubs.find((candidate) => candidate.id === club.clubId);
  return (
    <PageColumn>
      <PageTitle>Join {club.clubName}</PageTitle>

      {!actingPlayer ? (
        <Card title="Welcome! Who's playing?">
          {welcome && (
            <div className="mb-4">
              <ErrorState {...welcome.words} />
            </div>
          )}
          <PlayerForm
            id="welcome-name"
            label="Your name"
            hint="It's the name other players see on ladders and scores."
            submitLabel="Save"
            from={joinPath(code)}
          />
        </Card>
      ) : membership?.approved ? (
        <Card title="You're all set">
          <p className="text-fg-muted">
            {actingPlayer.name} is a member of {club.clubName} already. Your leagues and games are on Home.
          </p>
          <ButtonLink href="/" variant="secondary" className="mt-4">
            Go to Home
          </ButtonLink>
        </Card>
      ) : membership ? (
        <Card title="Waiting for approval">
          <p className="text-fg-muted">
            We&apos;ve passed {actingPlayer.name}&apos;s request to {club.clubName}&apos;s manager. Once they let you in, your leagues and
            games show up on Home.
          </p>
        </Card>
      ) : (
        <Card title="Ask to join">
          <p className="text-fg-muted">Ask, and one of the club&apos;s managers will take a look.</p>
          <form action={askToJoinClub} className="mt-4">
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="playerId" value={actingPlayer.id} />
            <SubmitButton fullWidth pendingLabel="Asking…">
              Ask to join {club.clubName}
            </SubmitButton>
          </form>
          {viewer.players.length > 1 && (
            <p className="mt-3 text-sm text-fg-muted">
              You&apos;re asking as {actingPlayer.name}. To ask for someone else, switch player at the top.
            </p>
          )}
        </Card>
      )}
    </PageColumn>
  );
}
