import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { GuestResults } from "@/components/guest-results";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { Pager } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { DoneState, ErrorState } from "@/components/ui/states";
import { TextLink } from "@/components/ui/text-link";
import { apiWithSession } from "@/lib/api/server";
import { membersHref } from "@/lib/club";
import { guestNotices, historyHref } from "@/lib/guest-results";
import { isId } from "@/lib/ids";
import { pageStart, pagesBeside } from "@/lib/paging";
import { guestWords as words } from "@/words/guest-results";

export const metadata = { title: words.title };

export default async function GuestHistoryPage({
  params,
  searchParams,
}: PageProps<"/manage/clubs/[clubId]/members/[playerId]/guest-results">): Promise<ReactNode> {
  const [api, { clubId, playerId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(clubId) || !isId(playerId)) notFound();
  const linked = query.linked === "1";
  const q = !linked && typeof query.q === "string" ? query.q.trim() : "";
  const offset = pageStart(query.offset);
  const { data, response } = await api.GET("/clubs/{clubId}/members/{playerId}/guest-results", {
    params: { path: { clubId, playerId }, query: { q: q || undefined, linked, offset } },
  });
  if (response.status === 403 || response.status === 404) notFound();
  if (!data && response.status !== 400) throw new Error(`Guest results failed with ${response.status}`);
  const path = historyHref(clubId, playerId);
  const notice = guestNotices.read(query);
  const { previous, next } = pagesBeside({ start: offset, total: data?.page.total ?? 0, size: data?.page.limit ?? 50 });
  const at = (start?: number): string | undefined =>
    start === undefined ? undefined : `${path}?${linked ? "linked=1" : "q=" + encodeURIComponent(q)}&offset=${start}`;

  return (
    <>
      <BackLink href={membersHref(clubId)}>{words.back}</BackLink>
      <PageTitle>{data ? words.open(data.playerName) : words.title}</PageTitle>
      <p>{data?.former ? words.formerHint : words.explain}</p>
      {notice?.kind === "done" && <DoneState tone="success">{notice.words}</DoneState>}
      {notice?.kind === "refused" && <ErrorState {...notice.words} />}
      <Card title={linked ? words.linked : words.find}>
        {!linked && (
          <SearchForm
            key={q}
            action={path}
            id="guest-name"
            label={words.label}
            hint={words.hint}
            maxLength={100}
            defaultValue={q || data?.playerName}
          />
        )}
        {!data?.former && <TextLink href={linked ? path : path + "?linked=1"}>{linked ? words.find : words.linked}</TextLink>}
        {!data ? (
          <ErrorState {...words.searchError} />
        ) : data.results.length ? (
          <GuestResults
            key={`${linked}-${offset}-${q}-${data.results.map((r) => r.gameId + ":" + r.place).join(",")}`}
            clubId={clubId}
            playerId={playerId}
            name={data.playerName}
            games={data.results}
            undo={linked}
            former={data.former}
          />
        ) : (
          <p>{linked ? words.none : words.empty}</p>
        )}
        {data && <Pager label={words.page} previousHref={at(previous)} nextHref={at(next)} />}
      </Card>
    </>
  );
}
