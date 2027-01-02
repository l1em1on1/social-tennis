import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ChallengeDetails } from "@/components/challenge-details";
import { ChallengeNotice } from "@/components/challenge-notice";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { VersusTitle } from "@/components/ui/versus";
import { sidesOf, yoursIn } from "@/lib/challenges";
import { getViewer } from "@/lib/viewer";
import { challengeWords } from "@/words/challenges";
import { readChallenge } from "./challenge";

export const metadata: Metadata = { title: challengeWords.title };

export default async function ChallengePage({ params, searchParams }: PageProps<"/challenges/[challengeId]">): Promise<ReactNode> {
  const [viewer, { challengeId }, query] = await Promise.all([getViewer(), params, searchParams]);
  const { challenge, lastDay } = await readChallenge(challengeId);

  return (
    <PageColumn>
      {challenge.score?.status === "Approved" ? (
        <BackLink href="/challenges">{challengeWords.results.back}</BackLink>
      ) : (
        <BackLink href="/">{challengeWords.back}</BackLink>
      )}
      <div className="flex flex-col gap-1">
        <PageTitle>
          <VersusTitle sides={sidesOf(challenge)} />
        </PageTitle>
        <p className="text-fg-muted">
          {challenge.clubName} · {challengeWords.kind[challenge.kind]}
        </p>
      </div>
      <ChallengeNotice query={query} />
      <ChallengeDetails challenge={challenge} playerId={yoursIn(challenge, viewer.actingPlayer?.id).playerId} lastDay={lastDay} />
    </PageColumn>
  );
}
