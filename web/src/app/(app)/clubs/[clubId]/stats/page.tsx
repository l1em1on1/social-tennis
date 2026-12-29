import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StatsSummary } from "@/components/stats-summary";
import { StatsPeriod } from "@/components/stats-period";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { clubStatsWords as words } from "@/words/club-stats";

export const metadata: Metadata = { title: words.title };

export default async function ClubStatsPage({ params, searchParams }: PageProps<"/clubs/[clubId]/stats">): Promise<ReactNode> {
  const [api, { clubId }, query] = await Promise.all([apiWithSession(), params, searchParams]);
  if (!isId(clubId)) notFound();

  const recent = query.period === "recent";
  const { data, response } = await api.GET("/clubs/{clubId}/stats", { params: { path: { clubId }, query: { recent } } });
  if (response.status === 404 || response.status === 403) notFound();
  if (!data) throw new Error(`GET /clubs/${clubId}/stats failed with ${response.status}`);

  return (
    <>
      <BackLink href="/">{words.home}</BackLink>
      <div>
        <PageTitle>{words.title}</PageTitle>
        <p className="text-lg wrap-anywhere">{data.name}</p>
      </div>
      <StatsPeriod path={`/clubs/${clubId}/stats`} recent={recent} />
      {!data.results ? <p>{recent ? words.emptyRecent : words.empty}</p> : <StatsSummary data={data} />}
    </>
  );
}
