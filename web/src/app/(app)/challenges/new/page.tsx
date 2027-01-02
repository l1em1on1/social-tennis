import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ChallengeForm } from "@/components/challenge-form";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { EmptyState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { getViewer } from "@/lib/viewer";
import { challengeWords as words } from "@/words/challenges";

export const metadata: Metadata = { title: words.challenge };

export default async function NewChallengePage({ searchParams }: PageProps<"/challenges/new">): Promise<ReactNode> {
  const [{ actingPlayer }, { club: chosen }] = await Promise.all([getViewer(), searchParams]);
  const clubs = actingPlayer?.clubs.filter((club) => club.approved) ?? [];
  const club = clubs.length === 1 ? clubs[0] : clubs.find(({ id }) => id === chosen);

  return (
    <PageColumn>
      <BackLink href="/">{words.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{words.challenge}</PageTitle>
        {club && actingPlayer && (
          <p className="text-fg-muted">
            {club.name} · {words.form.playingAs(actingPlayer.name)}
          </p>
        )}
      </div>
      {clubs.length === 0 && <EmptyState {...words.club.none} />}
      {clubs.length > 1 && !club && (
        <Card title={words.club.title} aria-label={words.club.title}>
          <p className="text-sm text-fg-muted">{words.club.hint}</p>
          <ul className="mt-2 divide-y divide-border">
            {clubs.map(({ id, name }) => (
              <LinkRow key={id} href={`/challenges/new?club=${id}`} title={name} />
            ))}
          </ul>
        </Card>
      )}
      {club && actingPlayer && <InClub clubId={club.id} playerId={actingPlayer.id} />}
    </PageColumn>
  );
}

async function InClub({ clubId, playerId }: { clubId: string; playerId: string }): Promise<ReactNode> {
  const api = await apiWithSession();
  const { data, response } = await api.GET("/clubs/{clubId}/players/{playerId}/challenge-candidates", {
    params: { path: { clubId, playerId } },
  });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /clubs/${clubId}/players/${playerId}/challenge-candidates failed with ${response.status}`);
  }
  return (
    <Card>
      {/* Another Club or Player starts it again: the members picked were the last one's. */}
      <ChallengeForm
        key={`${clubId}|${playerId}`}
        clubId={clubId}
        playerId={playerId}
        first={data.candidates}
        today={data.today}
        lastDay={data.lastDay}
        canCount={data.canCount}
      />
    </Card>
  );
}
