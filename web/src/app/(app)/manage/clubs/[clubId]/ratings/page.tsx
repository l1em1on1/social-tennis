import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClubRatingsTable } from "@/components/club-ratings-table";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { clubHref } from "@/lib/club";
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
          <ClubRatingsTable players={data.players} />
          <p className="text-sm text-fg-muted">{words.counted}</p>
        </>
      )}
    </>
  );
}
