import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
import { formatDate } from "@/lib/dates";
import { isId } from "@/lib/ids";
import { clubRatingsWords as words } from "@/words/club-ratings";

export const metadata: Metadata = { title: words.title };

export default async function ClubRatingsPage({ params }: PageProps<"/manage/clubs/[clubId]/ratings">): Promise<ReactNode> {
  const [api, { clubId }] = await Promise.all([apiWithSession(), params]);
  if (!isId(clubId)) notFound();

  const { data, response } = await api.GET("/clubs/{clubId}/ratings", { params: { path: { clubId } } });
  if (response.status === 403 || response.status === 404) notFound();
  if (!data) throw new Error(`GET /clubs/${clubId}/ratings failed with ${response.status}`);

  return (
    <>
      <BackLink href={clubHref(clubId)}>{words.back}</BackLink>
      <div>
        <PageTitle>{words.title}</PageTitle>
        <p className="text-lg wrap-anywhere">{data.name}</p>
      </div>
      {data.players.length === 0 ? (
        <p>{words.empty}</p>
      ) : (
        <>
          <p>{words.guide}</p>
          <div className="overflow-x-auto rounded-md bg-surface shadow-card">
            <table aria-label={words.title} className="w-full text-right text-sm tabular-nums">
              <thead className="bg-court text-xs text-court-fg">
                <tr>
                  <th scope="col" className="px-2 py-3 text-left">
                    {words.name}
                  </th>
                  <th scope="col" className="px-1">
                    {words.rating}
                  </th>
                  <th scope="col" className="px-1">
                    {words.results}
                  </th>
                  <th scope="col" className="px-2">
                    {words.latest}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.players.map((player) => (
                  <tr key={player.playerId}>
                    <th scope="row" className="px-2 py-3 text-left wrap-anywhere">
                      {player.name}
                      <span className="block text-xs font-normal text-fg-muted">
                        {words.level(player.level)}
                        {player.unclaimed && <> · {words.unclaimed}</>}
                      </span>
                    </th>
                    <td className="px-1 text-base font-bold">{player.rating?.toLocaleString("en-GB") ?? "—"}</td>
                    <td className="px-1">{player.results ?? "—"}</td>
                    <td className="max-w-24 px-2 text-xs">
                      {player.lastRatedOn ? (
                        <time dateTime={player.lastRatedOn}>{formatDate(player.lastRatedOn)}</time>
                      ) : player.rating === null ? (
                        words.pending
                      ) : player.results === 0 ? (
                        words.start
                      ) : (
                        words.unknown
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-fg-muted">{words.counted}</p>
        </>
      )}
    </>
  );
}
