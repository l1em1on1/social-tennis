import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ChallengeDetails } from "@/components/challenge-details";
import { ChallengeNotice } from "@/components/challenge-notice";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { VersusTitle } from "@/components/ui/versus";
import { apiWithSession } from "@/lib/api/server";
import { namesOn } from "@/lib/challenges";
import { isId } from "@/lib/ids";
import { getViewer } from "@/lib/viewer";
import { challengeWords } from "@/words/challenges";

export const metadata: Metadata = { title: challengeWords.title };

/** Only its own Players see it: a 404 for anyone else, its Club's Managers included. */
export default async function ChallengePage({ params, searchParams }: PageProps<"/challenges/[challengeId]">): Promise<ReactNode> {
  const [viewer, api, { challengeId }, query] = await Promise.all([getViewer(), apiWithSession(), params, searchParams]);
  if (!isId(challengeId)) {
    notFound();
  }
  const { data, response } = await api.GET("/challenges/{challengeId}", { params: { path: { challengeId } } });
  if (response.status === 404) {
    notFound();
  }
  if (!data) {
    throw new Error(`GET /challenges/${challengeId} failed with ${response.status}`);
  }

  const { challenge, lastDay } = data;
  const yours = challenge.players.filter((player) => player.isYours);
  const acting = yours.find((player) => player.playerId === viewer.actingPlayer?.id) ?? yours[0];

  return (
    <PageColumn>
      <BackLink href="/">{challengeWords.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>
          <VersusTitle sides={[namesOn(challenge, 1).join(" & "), namesOn(challenge, 2).join(" & ")]} />
        </PageTitle>
        <p className="text-fg-muted">
          {challenge.clubName} · {challengeWords.kind[challenge.kind]}
        </p>
      </div>
      <ChallengeNotice query={query} />
      <ChallengeDetails challenge={challenge} playerId={acting.playerId} lastDay={lastDay} />
    </PageColumn>
  );
}
