import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StatsSummary } from "@/components/stats-summary";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { leagueStatsWords as words } from "@/words/league-stats";

export const metadata: Metadata = { title: words.title };

export default async function LeagueStatsPage({ params }: PageProps<"/leagues/[leagueId]/stats">): Promise<ReactNode> {
  const [api, { leagueId }] = await Promise.all([apiWithSession(), params]);
  if (!isId(leagueId)) notFound();

  const { data, response } = await api.GET("/leagues/{leagueId}/stats", { params: { path: { leagueId } } });
  if (response.status === 404 || response.status === 403) notFound();
  if (!data) throw new Error(`GET /leagues/${leagueId}/stats failed with ${response.status}`);

  return (
    <>
      <BackLink href={`/leagues/${leagueId}`}>{words.back(data.name)}</BackLink>
      <PageTitle>{words.title}</PageTitle>
      {data.results ? <StatsSummary data={data} league /> : <p>{words.empty}</p>}
    </>
  );
}
