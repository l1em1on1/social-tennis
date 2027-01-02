import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ClubChallengeResults } from "@/components/club-challenge-results";
import { PageColumn } from "@/components/shell/page-column";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { pageRange, Pager } from "@/components/ui/pager";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { isId } from "@/lib/ids";
import { pagesBeside, pageStart } from "@/lib/paging";
import { challengeWords } from "@/words/challenges";

const words = challengeWords.manage;
export const metadata: Metadata = { title: words.results };

const PAGE_SIZE = 20;

export default async function ClubChallengesPage({
  params,
  searchParams,
}: PageProps<"/manage/clubs/[clubId]/challenges">): Promise<ReactNode> {
  const [api, { clubId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(clubId)) notFound();

  const offset = pageStart(query.offset);
  const { data, response } = await api.GET("/clubs/{clubId}/challenge-results", {
    params: { path: { clubId }, query: { offset, limit: PAGE_SIZE } },
  });
  if (response.status === 403 || response.status === 404) notFound();
  if (!data) throw new Error(`GET /clubs/${clubId}/challenge-results failed with ${response.status}`);

  const { results, page } = data;
  const { previous, next } = pagesBeside({ start: offset, total: page.total, size: PAGE_SIZE });
  const hrefAt = (start: number | undefined): string | undefined =>
    start === undefined ? undefined : `${clubHref(clubId)}/challenges${start > 0 ? `?offset=${start}` : ""}`;
  return (
    <PageColumn>
      <BackLink href={clubHref(clubId)}>{words.back}</BackLink>
      <div className="flex flex-col gap-1">
        <PageTitle>{words.results}</PageTitle>
        <p className="text-fg-muted">{words.guide}</p>
      </div>
      <ClubChallengeResults results={results} />
      {page.total > PAGE_SIZE && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-fg-muted">{pageRange(offset, results.length, page.total)}</p>
          <Pager label={challengeWords.results.pages} previousHref={hrefAt(previous)} nextHref={hrefAt(next)} />
        </div>
      )}
    </PageColumn>
  );
}
