import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChallengeResults } from "@/components/challenge-results";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { pageRange, Pager } from "@/components/ui/pager";
import { apiWithSession } from "@/lib/api/server";
import { pagesBeside, pageStart } from "@/lib/paging";
import { getViewer } from "@/lib/viewer";
import { challengeWords } from "@/words/challenges";

const words = challengeWords.results;
export const metadata: Metadata = { title: words.title };

const PAGE_SIZE = 20;
const hrefAt = (offset: number | undefined): string | undefined =>
  offset === undefined ? undefined : offset === 0 ? "/challenges" : `/challenges?offset=${offset}`;

export default async function ChallengeResultsPage({ searchParams }: PageProps<"/challenges">): Promise<ReactNode> {
  const [{ actingPlayer }, api, query] = await Promise.all([getViewer(), apiWithSession(), searchParams]);
  const offset = pageStart(query.offset);
  const answer =
    actingPlayer &&
    (await api.GET("/players/{playerId}/challenge-results", {
      params: { path: { playerId: actingPlayer.id }, query: { offset, limit: PAGE_SIZE } },
    }));
  if (answer && !answer.data) {
    throw new Error(`GET /players/${actingPlayer.id}/challenge-results failed with ${answer.response.status}`);
  }
  const { challenges, page } = answer?.data ?? { challenges: [], page: { total: 0 } };
  const { previous, next } = pagesBeside({ start: offset, total: page.total, size: PAGE_SIZE });
  const last = hrefAt(previous);
  if (challenges.length === 0 && last) redirect(last);
  return (
    <PageColumn>
      <BackLink href="/">{challengeWords.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{words.title}</PageTitle>
        {actingPlayer && <p className="text-fg-muted">{words.whose(actingPlayer.name)}</p>}
      </div>
      <ChallengeResults challenges={challenges} playerId={actingPlayer?.id ?? ""} />
      {page.total > PAGE_SIZE && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-fg-muted">{pageRange(offset, challenges.length, page.total)}</p>
          <Pager label={words.pages} previousHref={hrefAt(previous)} nextHref={hrefAt(next)} />
        </div>
      )}
    </PageColumn>
  );
}
